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

// 將連續空白與多重換行收斂成單一換行，避免簡介排版過於鬆散
function tidyDescription(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// 產出符合需求格式的 caption：
//   <a href="bookUrl"><b>#rank　title</b></a>
//
//   description
//
//   作者：author
// 整段不超過 CAPTION_MAX 字元；不夠時截斷簡介並補 …。
export function buildCaption(book: Book): string {
  const titleLine = `<a href="${escapeAttr(book.bookUrl)}"><b>#${book.rank} ${escapeHtml(book.title)}</b></a>`;
  const authorLine = book.author ? `作者：${escapeHtml(book.author)}` : '';
  const desc = tidyDescription(book.description);

  // 計算除簡介外的固定段落長度（含分隔符）
  const fixed = [titleLine, authorLine].filter(Boolean).join('\n\n');
  const separator = desc ? '\n\n' : '';
  const baseLen = fixed.length + separator.length;
  const budget = CAPTION_MAX - baseLen;

  let descPart = '';
  if (desc && budget > 1) {
    const escaped = escapeHtml(desc);
    if (escaped.length <= budget) {
      descPart = escaped;
    } else {
      // 預留 1 個字元給「…」；以原始字元為單位截斷再 escape
      const ellipsis = '…';
      // 二分搜尋找最長能放進 budget 的 prefix（escape 後）
      let lo = 0;
      let hi = desc.length;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        const test = escapeHtml(desc.slice(0, mid)) + ellipsis;
        if (test.length <= budget) lo = mid;
        else hi = mid - 1;
      }
      descPart = escapeHtml(desc.slice(0, lo)) + ellipsis;
    }
  }

  return [titleLine, descPart, authorLine].filter(Boolean).join('\n\n');
}
