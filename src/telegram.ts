import type { Env, LeaderboardKey } from './types';
import { LEADERBOARDS } from './leaderboards';
import { fetchLeaderboard } from './readmoo';
import { buildCaption, escapeHtml } from './format';
import { log } from './log';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function apiUrl(env: Env, method: string): string {
  return `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
}

async function callApi(
  env: Env,
  method: string,
  body: Record<string, unknown>,
  retries = 3,
): Promise<Record<string, unknown>> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const res = await fetch(apiUrl(env, method), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    // 5xx：exponential backoff，最多重試到用完次數
    if (res.status >= 500) {
      if (attempt < retries) {
        await sleep(500 * 2 ** (attempt - 1));
        continue;
      }
      throw new Error(`Telegram ${method} failed: ${res.status}`);
    }

    const data = (await res.json()) as {
      ok: boolean;
      description?: string;
      result?: unknown;
      parameters?: { retry_after?: number };
    };

    // 429：讀 retry_after 後重試
    if (!data.ok && res.status === 429) {
      const wait = (data.parameters?.retry_after ?? 5) * 1000;
      log.warn('telegram_rate_limited', { method, wait_ms: wait, attempt });
      if (attempt < retries) {
        await sleep(wait);
        continue;
      }
    }

    if (!data.ok) {
      throw new Error(`Telegram ${method} failed: ${data.description ?? res.status}`);
    }
    return data;
  }
  throw new Error(`Telegram ${method} failed after ${retries} retries`);
}

function sendMediaGroup(
  env: Env,
  chatId: string | number,
  media: Array<{ url: string; caption: string }>,
): Promise<unknown> {
  return callApi(env, 'sendMediaGroup', {
    chat_id: chatId,
    media: media.map(({ url, caption }) => ({
      type: 'photo',
      media: url,
      caption,
      parse_mode: 'HTML',
    })),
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

async function updateLoadingMessage(
  env: Env,
  chatId: string | number,
  messageId: number,
  text: string,
): Promise<void> {
  await editMessageText(env, chatId, messageId, text).catch((err) => {
    log.warn('edit_message_failed', { chatId, messageId, error: (err as Error).message });
  });
}

// 推送指定榜單前 5 名到 chatId。失敗時拋出錯誤交由呼叫端處理。
export async function pushLeaderboard(
  env: Env,
  chatId: string | number,
  key: LeaderboardKey,
): Promise<void> {
  const label = LEADERBOARDS[key].label;
  const loadingMsgId = await sendMessage(env, chatId, `⏳ 正在查詢 ${label}...`);

  const books = await fetchLeaderboard(key, 5);

  if (books.length === 0) {
    await updateLoadingMessage(
      env,
      chatId,
      loadingMsgId,
      `<b>${escapeHtml(label)}</b> 暫無資料`,
    );
    return;
  }

  const header = `📚 Readmoo ${label} Top ${books.length}`;
  await updateLoadingMessage(env, chatId, loadingMsgId, `<b>${escapeHtml(header)}</b>`);

  const withCover = books.filter((b) => b.coverUrl);
  const noCover = books.filter((b) => !b.coverUrl);

  if (withCover.length > 0) {
    await sendMediaGroup(
      env,
      chatId,
      withCover.map((b) => ({ url: b.coverUrl, caption: buildCaption(b) })),
    );
  }

  for (const book of noCover) {
    await sendMessage(env, chatId, buildCaption(book));
    await sleep(300);
  }
}
