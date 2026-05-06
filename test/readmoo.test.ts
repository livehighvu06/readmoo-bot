import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseLeaderboard, extractArray } from '../src/readmoo';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixtureHtml = readFileSync(
  join(__dirname, 'fixtures/instant.html'),
  'utf8',
);

describe('extractArray', () => {
  it('extracts top_books as a JSON array of 100 books', () => {
    const arr = extractArray<{ readmoo_id: string; title: string }>(
      fixtureHtml,
      'top_books',
    );
    expect(arr.length).toBe(100);
    expect(arr[0].readmoo_id).toBeTruthy();
    expect(arr[0].title).toBeTruthy();
  });

  it('extracts cover_data with readmoo_id mapping to book_cover', () => {
    const arr = extractArray<{ readmoo_id: string; book_cover: string }>(
      fixtureHtml,
      'cover_data',
    );
    expect(arr.length).toBeGreaterThan(0);
    expect(arr[0].book_cover).toMatch(/^https?:\/\//);
  });

  it('throws clear error when key is missing', () => {
    expect(() => extractArray(fixtureHtml, 'no_such_key_xyz')).toThrow(
      /Cannot locate/,
    );
  });
});

describe('parseLeaderboard', () => {
  it('returns 5 normalized books with required fields', () => {
    const books = parseLeaderboard(fixtureHtml, 5);
    expect(books).toHaveLength(5);
    for (const b of books) {
      expect(b.rank).toBeGreaterThan(0);
      expect(b.title).toBeTruthy();
      expect(b.price).toBeGreaterThan(0);
      expect(b.bookUrl).toMatch(/^https:\/\/readmoo\.com\/book\//);
      expect(b.coverUrl).toMatch(/^https?:\/\//);
    }
  });

  it('first book matches expected fixture data', () => {
    const books = parseLeaderboard(fixtureHtml, 1);
    expect(books[0].rank).toBe(1);
    // 從 fixture 觀察到第一本是丹．布朗的書
    expect(books[0].author).toContain('丹');
  });

  it('respects the limit parameter', () => {
    expect(parseLeaderboard(fixtureHtml, 1)).toHaveLength(1);
    expect(parseLeaderboard(fixtureHtml, 10)).toHaveLength(10);
  });
});
