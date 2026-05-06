import type { Env, LeaderboardKey } from './types';
import { LEADERBOARD_LABEL } from './types';
import { fetchLeaderboard } from './readmoo';
import { buildCaption, escapeHtml } from './format';

function apiUrl(env: Env, method: string): string {
  return `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
}

async function callApi(
  env: Env,
  method: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(apiUrl(env, method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { ok: boolean; description?: string; result?: unknown };
  if (!data.ok) {
    throw new Error(`Telegram ${method} failed: ${data.description ?? res.status}`);
  }
  return data;
}

export function sendPhoto(
  env: Env,
  chatId: string | number,
  photoUrl: string,
  caption: string,
): Promise<unknown> {
  return callApi(env, 'sendPhoto', {
    chat_id: chatId,
    photo: photoUrl,
    caption,
    parse_mode: 'HTML',
  });
}

export async function sendMessage(
  env: Env,
  chatId: string | number,
  text: string,
  options: { disablePreview?: boolean } = {},
): Promise<number> {
  const data = await callApi(env, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: options.disablePreview ?? false,
  });
  return (data.result as { message_id: number }).message_id;
}

function editMessageText(
  env: Env,
  chatId: string | number,
  messageId: number,
  text: string,
): Promise<Record<string, unknown>> {
  return callApi(env, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 推送指定榜單前 5 名到 chatId。失敗時拋出錯誤交由呼叫端處理。
export async function pushLeaderboard(
  env: Env,
  chatId: string | number,
  key: LeaderboardKey,
  headerOverride?: string,
): Promise<void> {
  const loadingMsgId = await sendMessage(env, chatId, '⏳ 正在查詢...');

  const books = await fetchLeaderboard(key, 5);

  if (books.length === 0) {
    await editMessageText(
      env,
      chatId,
      loadingMsgId,
      `<b>${escapeHtml(LEADERBOARD_LABEL[key])}</b> 暫無資料`,
    ).catch(() => {
      // 忽略編輯訊息的失敗
    });
    return;
  }

  const header = headerOverride ?? `📚 Readmoo ${LEADERBOARD_LABEL[key]} Top ${books.length}`;
  await editMessageText(env, chatId, loadingMsgId, `<b>${escapeHtml(header)}</b>`).catch(() => {
    // 忽略編輯訊息的失敗
  });

  for (const book of books) {
    const caption = buildCaption(book);
    if (book.coverUrl) {
      await sendPhoto(env, chatId, book.coverUrl, caption);
    } else {
      await sendMessage(env, chatId, caption);
    }
    await sleep(300);
  }
}
