import { describe, expect, it } from 'vitest';
import { computeZoneStats } from '../src/shared/stats';

describe('Draw statistics engine', () => {
  it('computes hot, cold, and omission counts accurately', () => {
    // 索引 0 为最新一期
    const draws = [
      [1, 2, 3],
      [1, 4, 5],
      [1, 2, 6],
    ];
    const stats = computeZoneStats(draws, 1, 6);
    expect(stats.totalDraws).toBe(3);

    const item1 = stats.items.find((x) => x.num === 1)!;
    expect(item1.count).toBe(3);
    expect(item1.omission).toBe(0);

    const item6 = stats.items.find((x) => x.num === 6)!;
    expect(item6.count).toBe(1);
    expect(item6.omission).toBe(2);

    expect(stats.hot[0].num).toBe(1);
    expect(stats.cold[0].num).toBe(6); // 同为 1 次时，遗漏 2 期排最冷
  });

  it('handles empty draw list gracefully', () => {
    const stats = computeZoneStats([], 1, 5);
    expect(stats.totalDraws).toBe(0);
    expect(stats.items).toHaveLength(5);
    expect(stats.items[0].rate).toBe(0);
  });
});
