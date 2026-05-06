import type { Book } from './types';

// Telegram sendPhoto caption 長度上限
export const CAPTION_MAX = 1024;

export function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replaceAll('"', '&quot;');
}

// 產出符合需求格式的 caption：
//   <a href="bookUrl"><b>#rank　title</b></a>
//
//   電子書售價：$price
//
//   作者：author
export function buildCaption(book: Book): string {
  const titleLine = `<a href="${escapeAttr(book.bookUrl)}"><b>#${book.rank} ${escapeHtml(book.title)}</b></a>`;
  const priceLine = book.price > 0 ? `電子書售價：$${Math.round(book.price / 100)}` : '';
  const authorLine = book.author ? `作者：${escapeHtml(book.author)}` : '';

  return [titleLine, priceLine, authorLine].filter(Boolean).join('\n\n');
}
