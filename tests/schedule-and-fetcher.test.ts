import { describe, expect, it } from 'vitest';
import { parseCustomJsonDraws } from '../src/server/services/fetcher';
import { findMatchingSyncSlot, getBeijingTimeParts } from '../src/server/services/schedule';

describe('Beijing time schedule matcher', () => {
  it('converts UTC date to Beijing time parts accurately', () => {
    // 2026-12-13 13:35:00 UTC = 2026-12-13 21:35:00 北京时间 (周日)
    const parts = getBeijingTimeParts(new Date('2026-12-13T13:35:00Z'));
    expect(parts.dateStr).toBe('2026-12-13');
    expect(parts.weekday).toBe(0);
    expect(parts.timeStr).toBe('21:35');
  });

  it('matches within 15-minute window and deduplicates executed slot', () => {
    const now = new Date('2026-12-13T13:35:00Z'); // 周日 21:35 北京时间
    const slot = findMatchingSyncSlot(now, true, [0, 2, 4], ['21:30', '22:00'], '');
    expect(slot).toBe('2026-12-13 21:30');

    // 已执行过同一 slot 不重复触发
    const dup = findMatchingSyncSlot(now, true, [0, 2, 4], ['21:30', '22:00'], '2026-12-13 21:30');
    expect(dup).toBeNull();

    // 禁用时不触发
    expect(findMatchingSyncSlot(now, false, [0, 2, 4], ['21:30'], '')).toBeNull();

    // 星期不匹配时不触发
    expect(findMatchingSyncSlot(now, true, [1, 3, 5], ['21:30'], '')).toBeNull();
  });
});

describe('Custom JSON draw parser', () => {
  it('parses standard custom draw array', () => {
    const draws = parseCustomJsonDraws({
      draws: [
        {
          issue: '2026146',
          drawDate: '2026-12-13',
          redBalls: [2, 8, 14, 20, 27, 32],
          blueBall: 11,
          prize1Amount: 7500000,
          prize2Amount: 180000,
        },
      ],
    });
    expect(draws).toHaveLength(1);
    expect(draws[0].issue).toBe('2026146');
    expect(draws[0].redBalls).toEqual([2, 8, 14, 20, 27, 32]);
    expect(draws[0].blueBall).toBe(11);
    expect(draws[0].source).toBe('custom');
  });
});
