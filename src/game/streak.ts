import { getTodayDateKey } from './challenges';

const STREAK_COUNT_STORAGE = 'sirocco_streak_count';
const LAST_PLAY_DATE_STORAGE = 'sirocco_last_play_date';

export interface StreakInfo {
  streak: number;
  activeToday: boolean;
}

/**
 * Parses YYYY-MM-DD into a UTC date timestamp at midnight.
 */
function parseDateKeyTimestamp(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) {
    return 0;
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

/**
 * Computes and updates daily consecutive login/play streak.
 */
export function updateAndGetStreak(todayKey: string = getTodayDateKey()): StreakInfo {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { streak: 1, activeToday: true };
  }

  const lastDate = window.localStorage.getItem(LAST_PLAY_DATE_STORAGE);
  let streak = Number(window.localStorage.getItem(STREAK_COUNT_STORAGE) || '1');
  if (isNaN(streak) || streak < 1) streak = 1;

  if (!lastDate) {
    // First time playing
    streak = 1;
    window.localStorage.setItem(STREAK_COUNT_STORAGE, String(streak));
    window.localStorage.setItem(LAST_PLAY_DATE_STORAGE, todayKey);
    return { streak, activeToday: true };
  }

  if (lastDate === todayKey) {
    return { streak, activeToday: true };
  }

  const lastTs = parseDateKeyTimestamp(lastDate);
  const todayTs = parseDateKeyTimestamp(todayKey);
  const diffDays = Math.round((todayTs - lastTs) / (1000 * 60 * 60 * 24));

  if (diffDays === 1) {
    // Consecutive day!
    streak += 1;
  } else if (diffDays > 1) {
    // Streak broken
    streak = 1;
  }

  window.localStorage.setItem(STREAK_COUNT_STORAGE, String(streak));
  window.localStorage.setItem(LAST_PLAY_DATE_STORAGE, todayKey);

  return { streak, activeToday: true };
}
