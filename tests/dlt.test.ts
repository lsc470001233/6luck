import { describe, expect, it } from 'vitest';
import {
  calculateDltEntryPrize,
  calculateDltTicketSetPrize,
  countDltTicketBets,
  DLT_FIXED_PRIZES_BOOSTED,
  DLT_FIXED_PRIZES_STANDARD,
  parseDltQuickText,
} from '../src/shared/dlt';
import type { DltDrawRecord, DltTicketEntry } from '../src/shared/types';
import { parse500DltHtmlDraws, parseSportteryDltJson } from '../src/server/services/dlt-fetcher';
import { parseDltOcrResponse } from '../src/server/services/ocr';

const SAMPLE_DLT_DRAW: DltDrawRecord = {
  issue: '2026142',
  drawDate: '2026-12-12',
  frontBalls: [13, 23, 28, 31, 35],
  backBalls: [3, 9],
  prize1Count: 7,
  prize1Amount: 6887954,
  prize1AddCount: 1,
  prize1AddAmount: 5510363,
  prize2Count: 115,
  prize2Amount: 122161,
  prize2AddCount: 22,
  prize2AddAmount: 97729,
  fixedPrizes: { ...DLT_FIXED_PRIZES_STANDARD },
  sales: 318448156,
  poolMoney: 786187552,
  source: 'sporttery',
  updatedAt: '2026-12-12T14:00:00.000Z',
};

describe('Super Lotto (DLT) 2026 7-tier prize engine', () => {
  it('calculates 1st prize with and without additional (追加) and tax', () => {
    const base = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 31, 35], backs: [3, 9], multiple: 1, additional: false },
      SAMPLE_DLT_DRAW,
    );
    expect(base.cost).toBe(2);
    expect(base.tiers[0].level).toBe(1);
    expect(base.totalGross).toBe(6887954);
    expect(base.totalTax).toBe(Math.round(6887954 * 0.2));

    const added = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 31, 35], backs: [3, 9], multiple: 1, additional: true },
      SAMPLE_DLT_DRAW,
    );
    expect(added.cost).toBe(3);
    expect(added.totalGross).toBe(6887954 + 5510363);
    expect(added.totalTax).toBe(Math.round((6887954 + 5510363) * 0.2));
  });

  it('covers 3rd through 7th fixed tiers and 8-billion pool boost', () => {
    // 三等奖: 5+0 (5000, 免税)
    const t3 = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 31, 35], backs: [1, 2], multiple: 3, additional: true },
      SAMPLE_DLT_DRAW,
    );
    expect(t3.tiers[0].level).toBe(3);
    expect(t3.totalGross).toBe(15000);
    expect(t3.totalTax).toBe(0); // 单注 5000 <= 10000 免税

    // 四等奖: 4+1 (300)
    const t4 = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 31, 1], backs: [3, 2], multiple: 1, additional: false },
      SAMPLE_DLT_DRAW,
    );
    expect(t4.tiers[0].level).toBe(4);
    expect(t4.totalNet).toBe(300);

    // 五等奖: 4+0 (150)
    const t5 = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 31, 1], backs: [1, 2], multiple: 1, additional: false },
      SAMPLE_DLT_DRAW,
    );
    expect(t5.tiers[0].level).toBe(5);
    expect(t5.totalNet).toBe(150);

    // 六等奖: 3+1 (15)
    const t6 = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 1, 2], backs: [3, 2], multiple: 1, additional: false },
      SAMPLE_DLT_DRAW,
    );
    expect(t6.tiers[0].level).toBe(6);
    expect(t6.totalNet).toBe(15);

    // 七等奖: 0+2 (5)
    const t7 = calculateDltEntryPrize(
      { type: 'single', fronts: [1, 2, 4, 5, 6], backs: [3, 9], multiple: 1, additional: false },
      SAMPLE_DLT_DRAW,
    );
    expect(t7.tiers[0].level).toBe(7);
    expect(t7.totalNet).toBe(5);

    // 奖池 >= 8 亿上浮测试
    const boostedDraw: DltDrawRecord = {
      ...SAMPLE_DLT_DRAW,
      poolMoney: 850_000_000,
      fixedPrizes: { ...DLT_FIXED_PRIZES_BOOSTED },
    };
    const t3Boost = calculateDltEntryPrize(
      { type: 'single', fronts: [13, 23, 28, 31, 35], backs: [1, 2], multiple: 1, additional: false },
      boostedDraw,
    );
    expect(t3Boost.totalNet).toBe(6666);
  });

  it('calculates multiple (复式) and dantuo (胆拖) tickets accurately', () => {
    // 6+3 复式: C(6,5)*C(3,2) = 18 注
    // 前区中5个+1个错(1)，后区中2个+1个错(12)
    // 前区5中(1种): 后区2中(1种)->1等奖x1, 后区1中(2种)->2等奖x2
    // 前区4中(5种): 后区2中(1种)->3等奖x5, 后区1中(2种)->4等奖x10
    const mult: DltTicketEntry = {
      type: 'multiple',
      fronts: [1, 13, 23, 28, 31, 35],
      backs: [3, 9, 12],
      multiple: 1,
      additional: false,
    };
    expect(countDltTicketBets(mult)).toBe(18);
    const res = calculateDltEntryPrize(mult, SAMPLE_DLT_DRAW);
    const byLevel = Object.fromEntries(res.tiers.map((t) => [t.level, t.totalCount]));
    expect(byLevel).toEqual({ 1: 1, 2: 2, 3: 5, 4: 10 });

    // 胆拖: 前胆2中 [13, 23]，前拖4中3 [28, 31, 35, 1]，后胆1中 [3]，后拖2中1 [9, 12]
    // 注数 C(4,3)*C(2,1) = 8 注
    const dt: DltTicketEntry = {
      type: 'dantuo',
      frontDan: [13, 23],
      frontTuo: [1, 28, 31, 35],
      backDan: [3],
      backTuo: [9, 12],
      multiple: 1,
      additional: false,
    };
    expect(countDltTicketBets(dt)).toBe(8);
    const dtRes = calculateDltTicketSetPrize([dt], SAMPLE_DLT_DRAW);
    const dtByLevel = Object.fromEntries(dtRes.aggregatedTiers.map((t) => [t.level, t.totalCount]));
    // 前拖选3: 全中3(1种, 总5红) / 中2(3种, 总4红); 后拖选1: 中1(1种, 总2蓝) / 中0(1种, 总1蓝)
    // 5+2(1), 5+1(1), 4+2(3 -> 三等奖), 4+1(3 -> 四等奖)
    expect(dtByLevel).toEqual({ 1: 1, 2: 1, 3: 3, 4: 3 });
  });

  it('parses DLT quick text with 追加 and multiple', () => {
    const { entries, errors } = parseDltQuickText('13 23 28 31 35 + 03 09 追加 x2');
    expect(errors).toHaveLength(0);
    expect(entries).toEqual([
      {
        type: 'single',
        fronts: [13, 23, 28, 31, 35],
        backs: [3, 9],
        multiple: 2,
        additional: true,
      },
    ]);
  });
});

describe('DLT upstream fetchers and OCR parser', () => {
  it('parses sporttery.cn JSON payload', () => {
    const draws = parseSportteryDltJson({
      value: {
        list: [
          {
            lotteryDrawNum: '26142',
            lotteryDrawResult: '13 23 28 31 35 03 09',
            lotteryDrawTime: '2026-12-12',
            totalSaleAmount: '318,448,156',
            poolBalanceAfterdraw: '786,187,551.86',
            prizeLevelList: [
              { prizeLevel: '一等奖', stakeCount: '7', stakeAmountFormat: '6887954' },
              { prizeLevel: '一等奖(追加)', stakeCount: '1', stakeAmountFormat: '5510363' },
              { prizeLevel: '二等奖', stakeCount: '115', stakeAmountFormat: '122161' },
              { prizeLevel: '二等奖(追加)', stakeCount: '22', stakeAmountFormat: '97729' },
              { prizeLevel: '三等奖', stakeCount: '1490', stakeAmountFormat: '5000' },
            ],
          },
        ],
      },
    });
    expect(draws).toHaveLength(1);
    expect(draws[0]).toMatchObject({
      issue: '2026142',
      frontBalls: [13, 23, 28, 31, 35],
      backBalls: [3, 9],
      prize1Amount: 6887954,
      prize1AddAmount: 5510363,
      prize2Amount: 122161,
      prize2AddAmount: 97729,
    });
  });

  it('parses 500.com DLT HTML with commented td cells', () => {
    const html = `
      <tbody id="tdata">
        <tr class="t_tr1"><!--<td>2</td>--><td class="t_tr1">26142</td><td class="cfont2">13</td><td class="cfont2">23</td><td class="cfont2">28</td><td class="cfont2">31</td><td class="cfont2">35</td><td class="cfont4">03</td><td class="cfont4">09</td><td class="t_tr1">786,187,552</td><td class="t_tr1">7</td><td class="t_tr1">6,887,954</td><td class="t_tr1">115</td><td class="t_tr1">122,161</td><td class="t_tr1">318,448,156</td><td class="t_tr1">2026-12-12</td></tr>
      </tbody>
    `;
    const draws = parse500DltHtmlDraws(html);
    expect(draws).toHaveLength(1);
    expect(draws[0]).toMatchObject({
      issue: '2026142',
      frontBalls: [13, 23, 28, 31, 35],
      backBalls: [3, 9],
      prize1Amount: 6887954,
      prize2Amount: 122161,
      source: '500',
    });
  });

  it('parses DLT OCR response JSON', () => {
    const res = parseDltOcrResponse(
      JSON.stringify({
        issue: '26142',
        entries: [
          { type: 'single', fronts: ['13', '23', '28', '31', '35'], backs: ['03', '09'], multiple: 2, additional: true },
        ],
        notes: '追加票',
      }),
    );
    expect(res.issue).toBe('2026142');
    expect(res.entries).toEqual([
      {
        type: 'single',
        fronts: [13, 23, 28, 31, 35],
        backs: [3, 9],
        multiple: 2,
        additional: true,
      },
    ]);
  });
});
