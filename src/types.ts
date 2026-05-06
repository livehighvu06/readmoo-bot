export type LeaderboardKey = 'instant' | 'sale' | 'reading' | 'new';

export interface Book {
  rank: number;
  title: string;
  author: string;
  description: string;
  bookUrl: string;
  coverUrl: string;
}

export interface Env {
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_CHAT_ID: string;
  WEBHOOK_SECRET: string;
}

export const LEADERBOARD_LABEL: Record<LeaderboardKey, string> = {
  instant: '綜合榜',
  sale: '暢銷榜',
  reading: '閱讀榜',
  new: '新書榜',
};
