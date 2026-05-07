import type { Book, LeaderboardKey } from './types';
import { LEADERBOARDS } from './leaderboards';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

interface RawBook {
  readmoo_id: string;
  title: string;
  main_contributor_name?: string;
  rank_no: number | string;
  sell_price?: number;
  cover?: { link?: string };
}

interface RawCover {
  readmoo_id: string;
  book_cover: string;
}

const CACHE_KEY_PREFIX = 'https://cache.local/readmoo/';
const CACHE_TTL_SECONDS = 300;

export async function fetchLeaderboard(
  key: LeaderboardKey,
  limit = 5,
): Promise<Book[]> {
  const cache = caches.default;
  const cacheKey = new Request(`${CACHE_KEY_PREFIX}${key}`);

  const cached = await cache.match(cacheKey);
  if (cached) {
    const html = await cached.text();
    return parseLeaderboard(html, limit);
  }

  const res = await fetch(LEADERBOARDS[key].url, {
    headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'zh-TW,zh;q=0.9' },
  });
  if (!res.ok) {
    throw new Error(`Readmoo fetch failed: ${res.status} ${res.statusText}`);
  }
  const html = await res.text();

  const toCache = new Response(html, {
    headers: { 'Cache-Control': `max-age=${CACHE_TTL_SECONDS}` },
  });
  await cache.put(cacheKey, toCache);

  return parseLeaderboard(html, limit);
}

export function parseLeaderboard(html: string, limit: number): Book[] {
  const topBooks = extractArray<RawBook>(html, 'top_books');
  const coverData = extractArray<RawCover>(html, 'cover_data');
  return normalizeBooks(topBooks, coverData, limit);
}

// 從 HTML 抽取 `<key>: [ ... ]` 範圍內的 JSON 陣列。
// 雖然外層 `window.READMOO_LEADERBOARD` 是 JS object literal（key 沒引號），
// 但每個 value 本身都是合法 JSON，只要精準切出陣列範圍即可 JSON.parse。
export function extractArray<T>(html: string, key: string): T[] {
  const pattern = new RegExp(`${key}\\s*:\\s*\\[`);
  const match = pattern.exec(html);
  if (!match) {
    throw new Error(`Cannot locate "${key}:" in HTML`);
  }
  const start = match.index + match[0].length - 1; // position of '['
  const end = findMatchingBracket(html, start);
  const slice = html.slice(start, end + 1);
  try {
    return JSON.parse(slice) as T[];
  } catch (err) {
    throw new Error(`Failed to JSON.parse ${key}: ${(err as Error).message}`);
  }
}

// 從 `[` 位置開始用括號計數找對應 `]`，正確忽略字串內的括號與跳脫字元。
function findMatchingBracket(s: string, openIdx: number): number {
  if (s[openIdx] !== '[') {
    throw new Error(`Expected '[' at index ${openIdx}, got '${s[openIdx]}'`);
  }
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openIdx; i < s.length; i++) {
    const c = s[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === '\\') {
      esc = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new Error('Unterminated array literal');
}

export function normalizeBooks(
  topBooks: RawBook[],
  coverData: RawCover[],
  limit: number,
): Book[] {
  const coverMap = new Map(coverData.map((c) => [c.readmoo_id, c.book_cover]));
  return topBooks.slice(0, limit).map((b) => ({
    rank: typeof b.rank_no === 'string' ? parseInt(b.rank_no, 10) : b.rank_no,
    title: b.title ?? '',
    author: b.main_contributor_name ?? '',
    price: b.sell_price ?? 0,
    bookUrl: b.cover?.link ?? `https://readmoo.com/book/${b.readmoo_id}`,
    coverUrl: coverMap.get(b.readmoo_id) ?? '',
  }));
}
