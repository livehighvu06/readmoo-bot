import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/readmoo', () => ({
  fetchLeaderboard: vi.fn(),
}));

import { sendMessage, pushLeaderboard } from '../src/telegram';
import { fetchLeaderboard } from '../src/readmoo';
import type { Env } from '../src/types';
import type { Book } from '../src/types';

const env: Env = {
  TELEGRAM_BOT_TOKEN: 'test-token',
  TELEGRAM_CHAT_ID: '-100123',
  WEBHOOK_SECRET: 'secret-xyz',
};

const sampleBooks: Book[] = [
  {
    rank: 1,
    title: '測試書 A',
    author: '作者甲',
    price: 199,
    bookUrl: 'https://readmoo.com/book/1',
    coverUrl: 'https://example.com/cover1.jpg',
  },
  {
    rank: 2,
    title: '測試書 B',
    author: '作者乙',
    price: 299,
    bookUrl: 'https://readmoo.com/book/2',
    coverUrl: 'https://example.com/cover2.jpg',
  },
];

function mockFetch(responses: Array<{ status: number; body: unknown }>) {
  let call = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(() => {
      const r = responses[Math.min(call++, responses.length - 1)];
      return Promise.resolve(
        new Response(JSON.stringify(r.body), { status: r.status }),
      );
    }),
  );
}

describe('sendMessage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('成功時回傳 message_id', async () => {
    mockFetch([{ status: 200, body: { ok: true, result: { message_id: 42 } } }]);
    const id = await sendMessage(env, 123, 'Hello');
    expect(id).toBe(42);
  });

  it('API 回傳 ok: false 時拋出錯誤', async () => {
    mockFetch([{ status: 200, body: { ok: false, description: 'Bad Request' } }]);
    await expect(sendMessage(env, 123, 'Hello')).rejects.toThrow('Bad Request');
  });

  it('429 時根據 retry_after 重試並最終成功', async () => {
    vi.useFakeTimers();
    mockFetch([
      {
        status: 429,
        body: { ok: false, description: 'Too Many Requests', parameters: { retry_after: 1 } },
      },
      { status: 200, body: { ok: true, result: { message_id: 99 } } },
    ]);

    const promise = sendMessage(env, 123, 'Hello');
    await vi.runAllTimersAsync();
    const id = await promise;
    expect(id).toBe(99);
    vi.useRealTimers();
  });

  it('5xx 時 exponential backoff 後重試', async () => {
    vi.useFakeTimers();
    mockFetch([
      { status: 503, body: {} },
      { status: 503, body: {} },
      { status: 200, body: { ok: true, result: { message_id: 7 } } },
    ]);

    const promise = sendMessage(env, 123, 'Hello');
    await vi.runAllTimersAsync();
    const id = await promise;
    expect(id).toBe(7);
    vi.useRealTimers();
  });

  it('連續 3 次 5xx 後拋出錯誤', async () => {
    vi.useFakeTimers();
    mockFetch([
      { status: 500, body: {} },
      { status: 500, body: {} },
      { status: 500, body: {} },
    ]);

    // 先掛上 rejects handler 再推進計時器，避免 unhandled rejection
    const assertion = expect(sendMessage(env, 123, 'Hello')).rejects.toThrow();
    await vi.runAllTimersAsync();
    await assertion;
    vi.useRealTimers();
  });
});

describe('pushLeaderboard', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('有書籍時依序發送 sendMessage (loading) + sendPhoto x N', async () => {
    vi.mocked(fetchLeaderboard).mockResolvedValue(sampleBooks);

    const calls: Array<{ status: number; body: unknown }> = [
      // sendMessage (loading)
      { status: 200, body: { ok: true, result: { message_id: 1 } } },
      // editMessageText (header)
      { status: 200, body: { ok: true, result: {} } },
      // sendPhoto x 2
      { status: 200, body: { ok: true, result: { message_id: 2 } } },
      { status: 200, body: { ok: true, result: { message_id: 3 } } },
    ];
    mockFetch(calls);

    await pushLeaderboard(env, 123, 'instant');

    expect(fetchLeaderboard).toHaveBeenCalledWith('instant', 5);
    const fetchMock = vi.mocked(globalThis.fetch as ReturnType<typeof vi.fn>);
    const methods = fetchMock.mock.calls.map((c) => {
      const url = c[0] as string;
      return url.split('/').pop();
    });
    expect(methods).toContain('sendMessage');
    expect(methods).toContain('editMessageText');
    expect(methods).toContain('sendPhoto');
  });

  it('無書籍時編輯 loading 訊息顯示「暫無資料」', async () => {
    vi.mocked(fetchLeaderboard).mockResolvedValue([]);

    mockFetch([
      { status: 200, body: { ok: true, result: { message_id: 1 } } },
      { status: 200, body: { ok: true, result: {} } },
    ]);

    await pushLeaderboard(env, 123, 'new');

    const fetchMock = vi.mocked(globalThis.fetch as ReturnType<typeof vi.fn>);
    const lastBody = JSON.parse(fetchMock.mock.calls[1][1]?.body as string) as {
      text: string;
    };
    expect(lastBody.text).toContain('暫無資料');
  });
});
