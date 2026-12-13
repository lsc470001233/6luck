import { describe, expect, it } from 'vitest';
import {
  calculateDigitEntryPrize,
  countDigitTicketBets,
  parseDigitQuickText,
} from '../src/shared/digits';
import { parse500DigitHtmlDraws, parseSportteryDigitJson } from '../src/server/services/digit-fetcher';
import { parseDigitOcrResponse } from '../src/server/services/ocr';

describe('FC3D / PL3 / PL5 calculation engine', () => {
  it('calculates direct (单式/复式) for 3D / PL3 and PL5 with tax', () => {
    // 3D 直选复式: 百[9], 十[5,6], 个[7] -> 2注，命中 9 5 7 -> 1040 元免税
    const r3 = calculateDigitEntryPrize(
      { lotteryType: 'fc3d', mode: 'direct', positions: [[9], [5, 6], [7]], multiple: 2 },
      { lotteryType: 'fc3d', digits: [9, 5, 7] },
    );
    expect(r3.bets).toBe(2);
    expect(r3.cost).toBe(8);
    expect(r3.winCount).toBe(2);
    expect(r3.grossAmount).toBe(2080);
    expect(r3.taxAmount).toBe(0);
    expect(r3.netAmount).toBe(2080);

    // 排列 5 直选命中: 100,000 元扣 20% 税 -> 税后 80,000 元
    const r5 = calculateDigitEntryPrize(
      { lotteryType: 'pl5', mode: 'direct', positions: [[9], [5], [7], [1], [5]], multiple: 1 },
      { lotteryType: 'pl5', digits: [9, 5, 7, 1, 5] },
    );
    expect(r5.grossAmount).toBe(100000);
    expect(r5.taxAmount).toBe(20000);
    expect(r5.netAmount).toBe(80000);
  });

  it('calculates group3 (组三) and group6 (组六) including triple-digit edge case', () => {
    // 组三复式选 3 个数 [5, 8, 9] -> 3*2 = 6 注
    const g3Entry = { lotteryType: 'pl3' as const, mode: 'group3' as const, positions: [[5, 8, 9]], multiple: 1 };
    expect(countDigitTicketBets(g3Entry)).toBe(6);

    // 开奖 5 8 5 (组三形态) -> 中 346 元
    expect(calculateDigitEntryPrize(g3Entry, { lotteryType: 'pl3', digits: [5, 8, 5] }).netAmount).toBe(346);
    // 开奖 5 5 5 (豹子) -> 组三不中
    expect(calculateDigitEntryPrize(g3Entry, { lotteryType: 'pl3', digits: [5, 5, 5] }).isWinner).toBe(false);
    // 开奖 5 8 9 (组六形态) -> 组三不中
    expect(calculateDigitEntryPrize(g3Entry, { lotteryType: 'pl3', digits: [5, 8, 9] }).isWinner).toBe(false);

    // 组六复式选 4 个数 [1, 5, 7, 9] -> C(4,3) = 4 注
    const g6Entry = { lotteryType: 'fc3d' as const, mode: 'group6' as const, positions: [[1, 5, 7, 9]], multiple: 2 };
    expect(countDigitTicketBets(g6Entry)).toBe(4);
    const g6Res = calculateDigitEntryPrize(g6Entry, { lotteryType: 'fc3d', digits: [9, 5, 7] });
    expect(g6Res.netAmount).toBe(346); // 173 * 2
  });

  it('parses quick text for 3D and PL5', () => {
    const r3 = parseDigitQuickText('9 5 7 x2\n组三 5 8\n组六 1 5 8 x3', 'fc3d');
    expect(r3.errors).toHaveLength(0);
    expect(r3.entries).toHaveLength(3);
    expect(r3.entries[0].mode).toBe('direct');
    expect(r3.entries[1].mode).toBe('group3');
    expect(r3.entries[2].mode).toBe('group6');

    const r5 = parseDigitQuickText('95715 x2', 'pl5');
    expect(r5.errors).toHaveLength(0);
    expect(r5.entries[0].positions).toEqual([[9], [5], [7], [1], [5]]);
    expect(r5.entries[0].multiple).toBe(2);
  });
});

describe('Digit games fetchers and OCR parser', () => {
  it('parses sporttery.cn PL3 and PL5 JSON', () => {
    const pl3 = parseSportteryDigitJson(
      {
        value: {
          list: [
            { lotteryDrawNum: '26332', lotteryDrawResult: '9 5 7', lotteryDrawTime: '2026-12-12', totalSaleAmount: '30,000,000' },
          ],
        },
      },
      'pl3',
    );
    expect(pl3[0]).toMatchObject({ lotteryType: 'pl3', issue: '2026332', digits: [9, 5, 7] });

    const pl5 = parseSportteryDigitJson(
      {
        value: {
          list: [
            { lotteryDrawNum: '26332', lotteryDrawResult: '9 5 7 1 5', lotteryDrawTime: '2026-12-12', totalSaleAmount: '20,000,000' },
          ],
        },
      },
      'pl5',
    );
    expect(pl5[0]).toMatchObject({ lotteryType: 'pl5', issue: '2026332', digits: [9, 5, 7, 1, 5] });
  });

  it('parses 500.com FC3D HTML with commented td cells', () => {
    const html = `<tr class="t_tr1"><!--<td>2</td>--><td>2026332</td><td class="cfont2">9 5 7</td><td class="cfont4">21</td><td class="t_tr1">99,325,564</td><td class="t_tr1">0</td><td class="t_tr1">1,040</td><td class="t_tr1">&nbsp;</td><td class="t_tr1">&nbsp;</td><td class="t_tr1">0</td><td class="t_tr1">173</td><td class="t_tr1">2026-12-12</td></tr>`;
    const draws = parse500DigitHtmlDraws(html, 'fc3d');
    expect(draws).toHaveLength(1);
    expect(draws[0]).toMatchObject({
      lotteryType: 'fc3d',
      issue: '2026332',
      digits: [9, 5, 7],
      sales: 99325564,
      drawDate: '2026-12-12',
    });
  });

  it('parses digit OCR response JSON', () => {
    const res = parseDigitOcrResponse(
      JSON.stringify({
        issue: '26332',
        entries: [{ mode: 'direct', positions: [[9], [5], [7]], multiple: 2 }],
      }),
      'fc3d',
    );
    expect(res.issue).toBe('2026332');
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].positions).toEqual([[9], [5], [7]]);
  });
});
