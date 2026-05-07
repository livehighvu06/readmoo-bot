export type LeaderboardKey = 'instant' | 'sale' | 'reading' | 'new';

export interface Book {
  rank: number;
  title: string;
  author: string;
  price: number;
  bookUrl: string;
  coverUrl: string;
}

export interface Env {
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_CHAT_ID: string;
  WEBHOOK_SECRET: string;
}
