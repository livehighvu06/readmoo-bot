import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/telegram', () => ({
  sendMessage: vi.fn().mockResolvedValue(1),
  pushLeaderboard: vi.fn().mockResolvedValue(undefined),
}));

import worker from '../src/index';
import { sendMessage, pushLeaderboard } from '../src/telegram';
import type { Env } from '../src/types';

const env: Env = {
  TELEGRAM_BOT_TOKEN: 'test-token',
  TELEGRAM_CHAT_ID: '-100123',
  WEBHOOK_SECRET: 'secret-xyz',
};

function makeCtx() {
  let captured: Promise<unknown> = Promise.resolve();
  const ctx = {
    waitUntil(p: Promise<unknown>) {
      captured = p;
    },
  } as unknown as ExecutionContext;
  return { ctx, flush: () => captured };
}

function webhookRequest(body: unknown, secret = 'secret-xyz'): Request {
  return new Request('https://example.com/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-Bot-Api-Secret-Token': secret,
    },
    body: JSON.stringify(body),
  });
}

async function dispatch(text: string) {
  const { ctx, flush } = makeCtx();
  const req = webhookRequest({ message: { chat: { id: 123 }, text } });
  await worker.fetch(req, env, ctx);
  await flush();
}

describe('fetch handler routing', () => {
  it('GET / 回傳健康檢查', async () => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(new Request('https://example.com/'), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('running');
  });

  it('未知路徑回傳 404', async () => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(new Request('https://example.com/foo'), env, ctx);
    expect(res.status).toBe(404);
  });

  it('secret token 錯誤回傳 401', async () => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(webhookRequest({}, 'wrong'), env, ctx);
    expect(res.status).toBe(401);
  });

  it('非法 JSON 回傳 400', async () => {
    const { ctx } = makeCtx();
    const req = new Request('https://example.com/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Bot-Api-Secret-Token': 'secret-xyz',
      },
      body: 'not-json{{{',
    });
    const res = await worker.fetch(req, env, ctx);
    expect(res.status).toBe(400);
  });

  it('合法 webhook 回傳 200', async () => {
    const { ctx } = makeCtx();
    const res = await worker.fetch(
      webhookRequest({ message: { chat: { id: 123 }, text: '/start' } }),
      env,
      ctx,
    );
    expect(res.status).toBe(200);
  });
});

describe('指令處理', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('/start 發送歡迎訊息', async () => {
    await dispatch('/start');
    expect(sendMessage).toHaveBeenCalledWith(
      env,
      123,
      expect.stringContaining('歡迎'),
      expect.anything(),
    );
  });

  it('/help 發送說明訊息', async () => {
    await dispatch('/help');
    expect(sendMessage).toHaveBeenCalledWith(
      env,
      123,
      expect.stringContaining('/instant'),
      expect.anything(),
    );
  });

  it('/instant 呼叫 pushLeaderboard(instant)', async () => {
    await dispatch('/instant');
    expect(pushLeaderboard).toHaveBeenCalledWith(env, 123, 'instant');
  });

  it('/sale 呼叫 pushLeaderboard(sale)', async () => {
    await dispatch('/sale');
    expect(pushLeaderboard).toHaveBeenCalledWith(env, 123, 'sale');
  });

  it('/reading 呼叫 pushLeaderboard(reading)', async () => {
    await dispatch('/reading');
    expect(pushLeaderboard).toHaveBeenCalledWith(env, 123, 'reading');
  });

  it('/new 呼叫 pushLeaderboard(new)', async () => {
    await dispatch('/new');
    expect(pushLeaderboard).toHaveBeenCalledWith(env, 123, 'new');
  });

  it('/reading@ReadmooBot extra 仍能正確辨識指令', async () => {
    await dispatch('/reading@ReadmooBot extra');
    expect(pushLeaderboard).toHaveBeenCalledWith(env, 123, 'reading');
  });

  it('未知指令回傳說明訊息', async () => {
    await dispatch('/foo');
    expect(sendMessage).toHaveBeenCalledWith(
      env,
      123,
      expect.stringContaining('/instant'),
      expect.anything(),
    );
    expect(pushLeaderboard).not.toHaveBeenCalled();
  });

  it('一般文字訊息不觸發任何動作', async () => {
    await dispatch('hello world');
    expect(sendMessage).not.toHaveBeenCalled();
    expect(pushLeaderboard).not.toHaveBeenCalled();
  });
});
