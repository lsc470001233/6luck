import { describe, expect, it } from 'vitest';
import {
  calculateEntryPrize,
  calculateTicketSetPrize,
  comb,
  countTicketBets,
  parseQuickText,
  validateTicket,
} from '../src/shared/ssq';
import type { DrawRecord, TicketEntry } from '../src/shared/types';

const SAMPLE_DRAW: DrawRecord = {
  issue: '2026145',
  drawDate: '2026-12-10',
  redBalls: [1, 5, 12, 18, 25, 31],
  blueBall: 8,
  prize1Count: 5,
  prize1Amount: 8000000,
  prize2Count: 120,
  prize2Amount: 150000,
  prize3Count: 1500,
  sales: 380000000,
  poolMoney: 2100000000,
  source: 'cwl',
  updatedAt: '2026-12-10T14:00:00.000Z',
};

describe('SSQ prize calculation engine', () => {
  it('computes combinations accurately', () => {
    expect(comb(6, 6)).toBe(1);
    expect(comb(7, 6)).toBe(7);
    expect(comb(10, 6)).toBe(210);
    expect(comb(5, 6)).toBe(0);
  });

  it('calculates all 6 prize tiers for single tickets', () => {
    // 1等奖: 6+1
    const r1 = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 18, 25, 31], blue: 8, multiple: 1 },
      SAMPLE_DRAW,
    );
    expect(r1.tiers[0].level).toBe(1);
    expect(r1.totalGross).toBe(8000000);
    expect(r1.totalTax).toBe(1600000);
    expect(r1.totalNet).toBe(6400000);

    // 2等奖: 6+0
    const r2 = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 18, 25, 31], blue: 1, multiple: 2 },
      SAMPLE_DRAW,
    );
    expect(r2.tiers[0].level).toBe(2);
    expect(r2.tiers[0].totalCount).toBe(2);
    expect(r2.totalGross).toBe(300000);
    expect(r2.totalTax).toBe(60000);
    expect(r2.totalNet).toBe(240000);

    // 3等奖: 5+1 (单注3000元，买10倍共30000元依然免税)
    const r3 = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 18, 25, 33], blue: 8, multiple: 10 },
      SAMPLE_DRAW,
    );
    expect(r3.tiers[0].level).toBe(3);
    expect(r3.totalGross).toBe(30000);
    expect(r3.totalTax).toBe(0);
    expect(r3.totalNet).toBe(30000);

    // 4等奖: 5+0 或 4+1
    const r4a = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 18, 25, 33], blue: 2, multiple: 1 },
      SAMPLE_DRAW,
    );
    expect(r4a.tiers[0].level).toBe(4);
    expect(r4a.totalNet).toBe(200);

    const r4b = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 18, 26, 33], blue: 8, multiple: 1 },
      SAMPLE_DRAW,
    );
    expect(r4b.tiers[0].level).toBe(4);
    expect(r4b.totalNet).toBe(200);

    // 5等奖: 4+0 或 3+1
    const r5 = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 19, 26, 33], blue: 8, multiple: 1 },
      SAMPLE_DRAW,
    );
    expect(r5.tiers[0].level).toBe(5);
    expect(r5.totalNet).toBe(10);

    // 6等奖: 0+1
    const r6 = calculateEntryPrize(
      { type: 'single', reds: [2, 3, 4, 6, 7, 9], blue: 8, multiple: 1 },
      SAMPLE_DRAW,
    );
    expect(r6.tiers[0].level).toBe(6);
    expect(r6.totalNet).toBe(5);

    // 未中奖: 3+0
    const miss = calculateEntryPrize(
      { type: 'single', reds: [1, 5, 12, 19, 26, 33], blue: 2, multiple: 1 },
      SAMPLE_DRAW,
    );
    expect(miss.isWinner).toBe(false);
    expect(miss.totalNet).toBe(0);
  });

  it('calculates multiple (复式) tickets accurately', () => {
    // 7+2 复式，红球全中6个+1个未中(33)，蓝球中1个(8)+1个未中(2)
    // 共 C(7,6)*2 = 14 注：
    // 蓝球中(7注)：1注 6+1(一等奖) + 6注 5+1(三等奖)
    // 蓝球不中(7注)：1注 6+0(二等奖) + 6注 5+0(四等奖)
    const entry: TicketEntry = {
      type: 'multiple',
      reds: [1, 5, 12, 18, 25, 31, 33],
      blues: [2, 8],
      multiple: 1,
    };
    expect(countTicketBets(entry)).toBe(14);

    const res = calculateEntryPrize(entry, SAMPLE_DRAW);
    const byLevel = Object.fromEntries(res.tiers.map((t) => [t.level, t.totalCount]));
    expect(byLevel).toEqual({ 1: 1, 2: 1, 3: 6, 4: 6 });
    expect(res.cost).toBe(28);
    expect(res.totalGross).toBe(8000000 + 150000 + 6 * 3000 + 6 * 200);
    expect(res.totalTax).toBe(1600000 + 30000);
  });

  it('calculates dantuo (胆拖) tickets accurately', () => {
    // 红胆2个全中 [1, 5]，红拖5个含3个中奖 [12, 18, 25, 2, 3]，蓝球 [8]
    // 单倍注数 C(5, 4) = 5 注
    // 拖码选4个：
    //   中3个拖码(3红+2胆=5红, +蓝 -> 三等奖): C(3,3)*C(2,1) = 2 注
    //   中2个拖码(2红+2胆=4红, +蓝 -> 四等奖): C(3,2)*C(2,2) = 3 注
    const entry: TicketEntry = {
      type: 'dantuo',
      redDan: [1, 5],
      redTuo: [2, 3, 12, 18, 25],
      blues: [8],
      multiple: 2,
    };
    expect(countTicketBets(entry)).toBe(5);
    const res = calculateEntryPrize(entry, SAMPLE_DRAW);
    const byLevel = Object.fromEntries(res.tiers.map((t) => [t.level, t.totalCount]));
    expect(byLevel).toEqual({ 3: 4, 4: 6 }); // 2倍
    expect(res.totalGross).toBe(4 * 3000 + 6 * 200);
    expect(res.totalTax).toBe(0);
  });

  it('aggregates multiple entries in a ticket set', () => {
    const summary = calculateTicketSetPrize(
      [
        { type: 'single', reds: [1, 5, 12, 18, 25, 33], blue: 8, multiple: 1 }, // 三等奖 3000
        { type: 'single', reds: [2, 3, 4, 6, 7, 9], blue: 8, multiple: 3 }, // 六等奖 5*3=15
      ],
      SAMPLE_DRAW,
    );
    expect(summary.totalBets).toBe(4);
    expect(summary.totalCost).toBe(8);
    expect(summary.totalGross).toBe(3015);
    expect(summary.totalNet).toBe(3015);
  });

  it('validates invalid tickets', () => {
    expect(
      validateTicket({ type: 'single', reds: [1, 5, 12, 18, 25, 34], blue: 8, multiple: 1 }),
    ).not.toBeNull();
    expect(
      validateTicket({
        type: 'dantuo',
        redDan: [1, 5],
        redTuo: [5, 12, 18, 25, 31],
        blues: [8],
        multiple: 1,
      }),
    ).not.toBeNull();
  });

  it('parses quick paste text lines', () => {
    const { entries, errors } = parseQuickText(
      '01 05 12 18 25 31 + 08\n02,06,11,19,24,30,33 | 04 12 x3',
    );
    expect(errors).toHaveLength(0);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      type: 'single',
      reds: [1, 5, 12, 18, 25, 31],
      blue: 8,
      multiple: 1,
    });
    expect(entries[1]).toEqual({
      type: 'multiple',
      reds: [2, 6, 11, 19, 24, 30, 33],
      blues: [4, 12],
      multiple: 3,
    });
  });
});
