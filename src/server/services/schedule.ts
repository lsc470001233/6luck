export interface BeijingTimeParts {
  dateStr: string;      // YYYY-MM-DD
  weekday: number;      // 0=周日, 1=周一 ... 6=周六
  minutesOfDay: number; // 0..1439
  timeStr: string;      // HH:MM
}

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

export function getBeijingTimeParts(date: Date): BeijingTimeParts {
  const bj = new Date(date.getTime() + BEIJING_OFFSET_MS);
  const year = bj.getUTCFullYear();
  const month = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const day = String(bj.getUTCDate()).padStart(2, '0');
  const hour = bj.getUTCHours();
  const minute = bj.getUTCMinutes();

  return {
    dateStr: `${year}-${month}-${day}`,
    weekday: bj.getUTCDay(),
    minutesOfDay: hour * 60 + minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

/**
 * 判断当前时间（北京时间）是否命中用户配置的自动拉取时间窗口。
 * 命中且未执行过则返回唯一 slotKey（如 "2026-12-13 21:30"），否则返回 null。
 */
export function findMatchingSyncSlot(
  now: Date,
  syncEnabled: boolean,
  syncDays: number[],
  syncTimes: string[],
  lastAutoSyncSlot: string,
  windowMinutes = 15,
): string | null {
  if (!syncEnabled || syncDays.length === 0 || syncTimes.length === 0) {
    return null;
  }

  const bj = getBeijingTimeParts(now);
  if (!syncDays.includes(bj.weekday)) {
    return null;
  }

  for (const rawTime of syncTimes) {
    const match = rawTime.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!match) continue;
    const targetMinutes = Number(match[1]) * 60 + Number(match[2]);
    if (bj.minutesOfDay >= targetMinutes && bj.minutesOfDay < targetMinutes + windowMinutes) {
      const slotKey = `${bj.dateStr} ${rawTime}`;
      if (slotKey !== lastAutoSyncSlot) {
        return slotKey;
      }
    }
  }

  return null;
}
