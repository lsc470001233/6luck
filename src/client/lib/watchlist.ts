import type { LotteryType } from '../../shared/types';

const STORAGE_PREFIX = '6luck_watchlist_v1:';

export function loadWatchlist<T>(lotteryType: LotteryType): T[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${lotteryType}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function saveWatchlist<T>(lotteryType: LotteryType, entries: T[]): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${lotteryType}`, JSON.stringify(entries));
  } catch {
    // 忽略隐私模式或配额限制
  }
}
