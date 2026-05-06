import { describe, it, expect } from 'vitest';
import { buildCaption, escapeHtml, CAPTION_MAX } from '../src/format';
import type { Book } from '../src/types';

const sample: Book = {
  rank: 1,
  title: '測試書名',
  author: '某作者',
  price: 25999,
  bookUrl: 'https://readmoo.com/book/123',
  coverUrl: 'https://example.com/cover.jpg',
};

describe('escapeHtml', () => {
  it('escapes &, <, >', () => {
    expect(escapeHtml('<b>&"hi"</b>')).toBe('&lt;b&gt;&amp;"hi"&lt;/b&gt;');
  });
});

describe('buildCaption', () => {
  it('produces title link, price, and author', () => {
    const out = buildCaption(sample);
    expect(out).toContain('<a href="https://readmoo.com/book/123">');
    expect(out).toContain('<b>#1 測試書名</b>');
    expect(out).toContain('電子書售價：$25999');
    expect(out).toContain('作者：某作者');
  });

  it('escapes special characters in fields', () => {
    const book: Book = {
      ...sample,
      title: 'A & B <test>',
      author: '<x>',
      bookUrl: 'https://example.com/?a=1&b=2',
    };
    const out = buildCaption(book);
    expect(out).toContain('A &amp; B &lt;test&gt;');
    expect(out).toContain('&lt;x&gt;');
    expect(out).toContain('href="https://example.com/?a=1&amp;b=2"');
  });

  it('omits author when empty', () => {
    const book: Book = { ...sample, author: '' };
    const out = buildCaption(book);
    expect(out).not.toContain('作者：');
    expect(out).toContain('<b>#1 測試書名</b>');
    expect(out).toContain('電子書售價：$25999');
  });

  it('omits price when zero', () => {
    const book: Book = { ...sample, price: 0 };
    const out = buildCaption(book);
    expect(out).not.toContain('電子書售價');
    expect(out).toContain('作者：某作者');
  });
});
