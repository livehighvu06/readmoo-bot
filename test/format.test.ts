import { describe, it, expect } from 'vitest';
import { buildCaption, escapeHtml, CAPTION_MAX } from '../src/format';
import type { Book } from '../src/types';

const sample: Book = {
  rank: 1,
  title: '測試書名',
  author: '某作者',
  description: '這是簡介。',
  bookUrl: 'https://readmoo.com/book/123',
  coverUrl: 'https://example.com/cover.jpg',
};

describe('escapeHtml', () => {
  it('escapes &, <, >', () => {
    expect(escapeHtml('<b>&"hi"</b>')).toBe('&lt;b&gt;&amp;"hi"&lt;/b&gt;');
  });
});

describe('buildCaption', () => {
  it('produces title link, description, and author', () => {
    const out = buildCaption(sample);
    expect(out).toContain('<a href="https://readmoo.com/book/123">');
    expect(out).toContain('<b>#1 測試書名</b>');
    expect(out).toContain('這是簡介。');
    expect(out).toContain('作者：某作者');
  });

  it('escapes special characters in fields', () => {
    const book: Book = {
      ...sample,
      title: 'A & B <test>',
      author: '<x>',
      description: 'has & < >',
      bookUrl: 'https://example.com/?a=1&b=2',
    };
    const out = buildCaption(book);
    expect(out).toContain('A &amp; B &lt;test&gt;');
    expect(out).toContain('&lt;x&gt;');
    expect(out).toContain('has &amp; &lt; &gt;');
    expect(out).toContain('href="https://example.com/?a=1&amp;b=2"');
  });

  it('truncates long description so total length fits within caption limit', () => {
    const longDesc = '簡'.repeat(2000);
    const book: Book = { ...sample, description: longDesc };
    const out = buildCaption(book);
    expect(out.length).toBeLessThanOrEqual(CAPTION_MAX);
    expect(out).toContain('…');
    expect(out).toContain('作者：某作者');
  });

  it('omits empty author / description gracefully', () => {
    const book: Book = { ...sample, author: '', description: '' };
    const out = buildCaption(book);
    expect(out).not.toContain('作者：');
    expect(out).toContain('<b>#1 測試書名</b>');
  });
});
