import { describe, expect, it } from 'vitest';
import { calculateExtEntryPrize, countExtTicketBets } from '../src/shared/ext-games';
import type { ExtDrawRecord } from '../src/shared/types';
import { parse500XmlDraws, parseSportteryQxcJson } from '../src/server/services/ext-fetcher';
import { parseExtOcrResponse } from '../src/server/services/ocr';

const KL8_DRAW: ExtDrawRecord = {
  lotteryType: 'kl8',
  issue: '2026332',
  drawDate: '2026-12-12',
  mainNumbers: [4, 7, 17, 21, 22, 24, 27, 28, 30, 31, 36, 42, 45, 48, 55, 59, 60, 66, 69, 73],
  floatingPrizes: { x10z10: 5000000 },
  sales: 105004548,
  poolMoney: 0,
  source: '500',
  updatedAt: '2026-12-12T14:00:00Z',
};

const QLC_DRAW: ExtDrawRecord = {
  lotteryType: 'qlc',
  issue: '2026143',
  drawDate: '2026-12-11',
  mainNumbers: [1, 3, 4, 15, 18, 28, 30],
  specialNumber: 5,
  floatingPrizes: { '1': 1200000, '2': 25000, '3': 3000 },
  sales: 0,
  poolMoney: 0,
  source: '500',
  updatedAt: '2026-12-11T14:00:00Z',
};

const QXC_DRAW: ExtDrawRecord = {
  lotteryType: 'qxc',
  issue: '2026142',
  drawDate: '2026-12-11',
  mainNumbers: [6, 9, 9, 3, 9, 1, 14],
  floatingPrizes: { '1': 5000000, '2': 311900 },
  sales: 0,
  poolMoney: 7537708,
  source: 'sporttery',
  updatedAt: '2026-12-11T14:00:00Z',
};

describe('KL8 / QLC / QXC prize engines', () => {
  it('calculates KL8 pick-10 all-miss (选十中0) and pick-8 jackpot with tax', () => {
    // 选十全不中 -> 2 元安慰奖
    const miss10 = calculateExtEntryPrize(
      { lotteryType: 'kl8', pick: 10, numbers: [1, 2, 3, 5, 6, 8, 9, 10, 11, 12], multiple: 2 },
      KL8_DRAW,
    );
    expect(miss10.isWinner).toBe(true);
    expect(miss10.totalNet).toBe(4);

    // 选八中8 -> 50,000 元，扣 20% 税 -> 税后 40,000 元
    const hit8 = calculateExtEntryPrize(
      { lotteryType: 'kl8', pick: 8, numbers: [4, 7, 17, 21, 22, 24, 27, 28], multiple: 1 },
      KL8_DRAW,
    );
    expect(hit8.totalGross).toBe(50000);
    expect(hit8.totalTax).toBe(10000);
    expect(hit8.totalNet).toBe(40000);
  });

  it('calculates QLC multiple (8码复式) accurately', () => {
    // 选 8 个号码包含 7 个基本号 + 1 个特别号(5)：C(8,7) = 8 注
    // 其中 1 注为 7 基本号(一等奖)，7 注为 6 基本号 + 1 特别号(二等奖)
    const entry = {
      lotteryType: 'qlc' as const,
      numbers: [1, 3, 4, 5, 15, 18, 28, 30],
      multiple: 1,
    };
    expect(countExtTicketBets(entry)).toBe(8);
    const res = calculateExtEntryPrize(entry, QLC_DRAW);
    const byKey = Object.fromEntries(res.tiers.map((t) => [t.key, t.totalCount]));
    expect(byKey).toEqual({ qlc_1: 1, qlc_2: 7 });
  });

  it('calculates QXC positional multiple via DP accurately', () => {
    // 第1位选 [6, 0] (1中1错), 其余5位全中, 第7位选 [14, 0] (1中1错) -> 共 4 注
    // 6+1 -> 一等奖 x1, 6+0 -> 二等奖 x1, 5+1 -> 三等奖 x1, 5+0 -> 四等奖 x1
    const entry = {
      lotteryType: 'qxc' as const,
      positions: [[0, 6], [9], [9], [3], [9], [1], [0, 14]],
      multiple: 1,
    };
    expect(countExtTicketBets(entry)).toBe(4);
    const res = calculateExtEntryPrize(entry, QXC_DRAW);
    const byKey = Object.fromEntries(res.tiers.map((t) => [t.key, t.totalCount]));
    expect(byKey).toEqual({ qxc_1: 1, qxc_2: 1, qxc_3: 1, qxc_4: 1 });
  });
});

describe('Ext games XML and JSON fetchers', () => {
  it('parses 500.com XML for KL8 and QLC', () => {
    const kl8Xml = `<xml><row expect="2026332" opencode="04,07,17,21,22,24,27,28,30,31,36,42,45,48,55,59,60,66,69,73" opentime="2026-12-12 21:30:00"/></xml>`;
    const kl8 = parse500XmlDraws(kl8Xml, 'kl8');
    expect(kl8).toHaveLength(1);
    expect(kl8[0].mainNumbers).toHaveLength(20);

    const qlcXml = `<xml><row expect="26143" opencode="01,03,04,15,18,28,30|05" opentime="2026-12-11 21:15:00"/></xml>`;
    const qlc = parse500XmlDraws(qlcXml, 'qlc');
    expect(qlc).toHaveLength(1);
    expect(qlc[0]).toMatchObject({ issue: '2026143', mainNumbers: [1, 3, 4, 15, 18, 28, 30], specialNumber: 5 });
  });

  it('parses sporttery.cn QXC JSON', () => {
    const qxc = parseSportteryQxcJson({
      value: {
        list: [
          {
            lotteryDrawNum: '26142',
            lotteryDrawResult: '6 9 9 3 9 1 14',
            lotteryDrawTime: '2026-12-11',
            prizeLevelList: [
              { prizeLevel: '一等奖', stakeAmountFormat: '5000000' },
              { prizeLevel: '二等奖', stakeAmountFormat: '311900' },
            ],
          },
        ],
      },
    });
    expect(qxc).toHaveLength(1);
    expect(qxc[0]).toMatchObject({
      issue: '2026142',
      mainNumbers: [6, 9, 9, 3, 9, 1, 14],
      floatingPrizes: { '1': 5000000, '2': 311900 },
    });
  });

  it('parses KL8, QLC, and QXC OCR JSON responses', () => {
    const kl8 = parseExtOcrResponse(
      JSON.stringify({ issue: '2026332', entries: [{ pick: 5, numbers: ['04', '07', '17', '21', '22'], multiple: 2 }] }),
      'kl8',
    );
    expect(kl8.entries).toHaveLength(1);
    expect(kl8.entries[0]).toMatchObject({ lotteryType: 'kl8', pick: 5, multiple: 2 });

    const qlc = parseExtOcrResponse(
      JSON.stringify({ issue: '26143', entries: [{ numbers: [1, 3, 4, 15, 18, 28, 30], multiple: 1 }] }),
      'qlc',
    );
    expect(qlc.issue).toBe('2026143');
    expect(qlc.entries).toHaveLength(1);

    const qxc = parseExtOcrResponse(
      JSON.stringify({ issue: '26142', entries: [{ positions: [[6], [9], [9], [3], [9], [1], [14]], multiple: 1 }] }),
      'qxc',
    );
    expect(qxc.entries).toHaveLength(1);
  });
});
