import type { Env, LeaderboardKey } from './types';
import { pushLeaderboard, sendMessage } from './telegram';

interface TelegramUpdate {
  message?: {
    chat: { id: number };
    text?: string;
  };
}

const COMMAND_TO_KEY: Record<string, LeaderboardKey> = {
  '/instant': 'instant',
  '/sale': 'sale',
  '/reading': 'reading',
  '/new': 'new',
};

const START_TEXT = [
  '👋 歡迎使用 Readmoo 排行榜機器人！',
  '',
  '輸入 /help 查看可用指令。',
].join('\n');

const HELP_TEXT = [
  '📚 可用指令：',
  '/instant - 綜合榜前 5 名',
  '/sale - 暢銷榜前 5 名',
  '/reading - 閱讀榜前 5 名',
  '/new - 新書榜前 5 名',
  '/help - 顯示此訊息',
].join('\n');

function parseCommand(text: string): LeaderboardKey | null {
  // 取第一段（去掉 @BotName、後續參數），允許 "/reading@ReadmooBot extra"
  const first = text.trim().split(/\s+/)[0];
  const cmd = first.split('@')[0].toLowerCase();
  return COMMAND_TO_KEY[cmd] ?? null;
}

async function handleUpdate(env: Env, update: TelegramUpdate): Promise<void> {
  const msg = update.message;
  if (!msg?.text) return;

  const cmd = msg.text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();

  if (cmd === '/start') {
    await sendMessage(env, msg.chat.id, START_TEXT, { disablePreview: true });
    return;
  }

  if (cmd === '/help') {
    await sendMessage(env, msg.chat.id, HELP_TEXT, { disablePreview: true });
    return;
  }

  const key = parseCommand(msg.text);
  if (key) {
    await pushLeaderboard(env, msg.chat.id, key);
    return;
  }

  if (msg.text.startsWith('/')) {
    await sendMessage(env, msg.chat.id, HELP_TEXT, { disablePreview: true });
  }
}

async function handleWebhook(
  req: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const secret = req.headers.get('X-Telegram-Bot-Api-Secret-Token');
  if (secret !== env.WEBHOOK_SECRET) {
    return new Response('Unauthorized', { status: 401 });
  }
  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  // Telegram webhook 5 秒 timeout，把實際處理丟到背景
  ctx.waitUntil(
    handleUpdate(env, update).catch(async (err) => {
      console.error('handleUpdate error', err);
      const chatId = update.message?.chat.id;
      if (chatId) {
        try {
          await sendMessage(env, chatId, `⚠️ 取得榜單失敗：${(err as Error).message}`);
        } catch (e) {
          console.error('failed to notify chat', e);
        }
      }
    }),
  );
  return new Response('OK');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/webhook') {
      return handleWebhook(req, env, ctx);
    }
    if (req.method === 'GET' && url.pathname === '/') {
      return new Response('readmoo-telegram-bot is running');
    }
    return new Response('Not Found', { status: 404 });
  },

  async scheduled(
    _event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      pushLeaderboard(env, env.TELEGRAM_CHAT_ID, 'reading').catch(async (err) => {
        console.error('scheduled push failed', err);
        try {
          await sendMessage(
            env,
            env.TELEGRAM_CHAT_ID,
            `⚠️ 每日閱讀榜推送失敗：${(err as Error).message}`,
          );
        } catch (e) {
          console.error('failed to notify on scheduled error', e);
        }
      }),
    );
  },
};
