import type { LeaderboardKey } from './types';

export interface LeaderboardConfig {
  url: string;
  label: string;
  command: string;
}

export const LEADERBOARDS: Record<LeaderboardKey, LeaderboardConfig> = {
  instant: {
    url: 'https://readmoo.com/leaderboard/book/instant/',
    label: '綜合榜',
    command: '/instant',
  },
  sale: {
    url: 'https://readmoo.com/leaderboard/book/sale/',
    label: '暢銷榜',
    command: '/sale',
  },
  reading: {
    url: 'https://readmoo.com/leaderboard/book/reading/',
    label: '閱讀榜',
    command: '/reading',
  },
  new: {
    url: 'https://readmoo.com/leaderboard/book/new/',
    label: '新書榜',
    command: '/new',
  },
};

export function parseLeaderboardCommand(text: string): LeaderboardKey | null {
  const first = text.trim().split(/\s+/)[0];
  const cmd = first.split('@')[0].toLowerCase();
  for (const [key, config] of Object.entries(LEADERBOARDS)) {
    if (config.command === cmd) return key as LeaderboardKey;
  }
  return null;
}
