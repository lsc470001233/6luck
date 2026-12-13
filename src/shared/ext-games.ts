import { BET_UNIT_PRICE, calcUnitTax, comb } from './ssq';
import type {
  ExtCheckSummary,
  ExtDrawRecord,
  ExtEntryCheckResult,
  ExtLotteryType,
  ExtPrizeTierSummary,
  ExtTicketEntry,
} from './types';

export const EXT_GAME_META: Record<
  ExtLotteryType,
  { name: string; shortName: string; scheduleNote: string }
> = {
  kl8: { name: '福彩快乐 8', shortName: '快乐8', scheduleNote: '每日开奖' },
  qlc: { name: '福彩七乐彩', shortName: '七乐彩', scheduleNote: '每周一/三/五开奖' },
  qxc: { name: '体彩七星彩', shortName: '七星彩', scheduleNote: '每周二/五/日开奖' },
};

/**
 * 快乐 8 官方固定奖金表（选一至选十，key = pick, value = { hits: yuan }）
 * 注：选十中十为浮动奖（封顶 500 万），默认占位 5000000 或读当期浮动奖金
 */
export const KL8_PRIZE_TABLE: Record<number, Record<number, number>> = {
  1: { 1: 4.6 },
  2: { 2: 19 },
  3: { 3: 53, 2: 3 },
  4: { 4: 100, 3: 5, 2: 3 },
  5: { 5: 1000, 4: 21, 3: 3 },
  6: { 6: 3000, 5: 30, 4: 10, 3: 3 },
  7: { 7: 10000, 6: 288, 5: 28, 4: 4, 0: 2 },
  8: { 8: 50000, 7: 800, 6: 88, 5: 10, 4: 3, 0: 2 },
  9: { 9: 300000, 8: 2000, 7: 200, 6: 20, 5: 5, 4: 3, 0: 2 },
  10: { 10: 5000000, 9: 8000, 8: 800, 7: 80, 6: 5, 5: 3, 0: 2 },
};

const QLC_FIXED_PRIZES: Record<number, number> = {
  4: 200,
  5: 50,
  6: 10,
  7: 5,
};

const QXC_FIXED_PRIZES: Record<number, number> = {
  3: 3000,
  4: 500,
  5: 30,
  6: 5,
};

function hasDuplicates(arr: number[]): boolean {
  return new Set(arr).size !== arr.length;
}

function inRange(arr: number[], min: number, max: number): boolean {
  return arr.every((n) => Number.isInteger(n) && n >= min && n <= max);
}

export function validateExtTicket(entry: ExtTicketEntry): string | null {
  if (!Number.isInteger(entry.multiple) || entry.multiple < 1 || entry.multiple > 99) {
    return '倍数必须为 1 到 99 之间的整数';
  }

  if (entry.lotteryType === 'kl8') {
    if (!Number.isInteger(entry.pick) || entry.pick < 1 || entry.pick > 10) {
      return '快乐 8 玩法必须为选一到选十（1–10）';
    }
    if (entry.numbers.length < entry.pick || entry.numbers.length > 20) {
      return `选${entry.pick}需选择 ${entry.pick}–20 个号码`;
    }
    if (!inRange(entry.numbers, 1, 80) || hasDuplicates(entry.numbers)) {
      return '快乐 8 号码必须在 01–80 之间且不能重复';
    }
    return null;
  }

  if (entry.lotteryType === 'qlc') {
    if (entry.numbers.length < 7 || entry.numbers.length > 15) {
      return '七乐彩需选择 7–15 个号码';
    }
    if (!inRange(entry.numbers, 1, 30) || hasDuplicates(entry.numbers)) {
      return '七乐彩号码必须在 01–30 之间且不能重复';
    }
    return null;
  }

  if (entry.lotteryType === 'qxc') {
    if (!Array.isArray(entry.positions) || entry.positions.length !== 7) {
      return '七星彩必须包含 7 个数位';
    }
    for (let i = 0; i < 6; i++) {
      const p = entry.positions[i] ?? [];
      if (p.length === 0 || !inRange(p, 0, 9) || hasDuplicates(p)) {
        return `第 ${i + 1} 位请至少选择 1 个 0–9 的不重复数字`;
      }
    }
    const p7 = entry.positions[6] ?? [];
    if (p7.length === 0 || !inRange(p7, 0, 14) || hasDuplicates(p7)) {
      return '第 7 位（后区）请至少选择 1 个 0–14 的不重复数字';
    }
    return null;
  }

  return '未知彩种';
}

export function countExtTicketBets(entry: ExtTicketEntry): number {
  if (entry.lotteryType === 'kl8') return comb(entry.numbers.length, entry.pick);
  if (entry.lotteryType === 'qlc') return comb(entry.numbers.length, 7);
  return entry.positions.reduce((acc, p) => acc * p.length, 1);
}

function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

function buildTier(
  key: string,
  label: string,
  baseCount: number,
  multiple: number,
  unitPrize: number,
  isFloating: boolean,
): ExtPrizeTierSummary {
  const totalCount = baseCount * multiple;
  const unitTax = calcUnitTax(unitPrize);
  const grossAmount = roundMoney(unitPrize * totalCount);
  const taxAmount = roundMoney(unitTax * totalCount);
  const netAmount = roundMoney(grossAmount - taxAmount);
  return {
    key,
    label,
    totalCount,
    unitPrize,
    unitTax,
    grossAmount,
    taxAmount,
    netAmount,
    isFloating,
  };
}

export function calculateExtEntryPrize(
  entry: ExtTicketEntry,
  draw: ExtDrawRecord,
): ExtEntryCheckResult {
  const err = validateExtTicket(entry);
  if (err) throw new Error(err);

  const bets = countExtTicketBets(entry);
  const cost = bets * BET_UNIT_PRICE * entry.multiple;
  const tiers: ExtPrizeTierSummary[] = [];

  if (entry.lotteryType === 'kl8') {
    const drawSet = new Set(draw.mainNumbers);
    const hits = entry.numbers.filter((n) => drawSet.has(n)).length;
    const misses = entry.numbers.length - hits;
    const table = KL8_PRIZE_TABLE[entry.pick] ?? {};

    for (let k = entry.pick; k >= 0; k--) {
      const tablePrize = table[k];
      if (tablePrize === undefined) continue;
      const ways = comb(hits, k) * comb(misses, entry.pick - k);
      if (ways === 0) continue;

      const isFloating = entry.pick === 10 && k === 10;
      const unitPrize = isFloating ? (draw.floatingPrizes['x10z10'] ?? 0) : tablePrize;
      const label = k === 0 ? `选${entry.pick}中0（全不中）` : `选${entry.pick}中${k}`;
      tiers.push(buildTier(`x${entry.pick}z${k}`, label, ways, entry.multiple, unitPrize, isFloating));
    }
  } else if (entry.lotteryType === 'qlc') {
    const mainSet = new Set(draw.mainNumbers);
    const hitsMain = entry.numbers.filter((n) => mainSet.has(n)).length;
    const hitSpecial =
      draw.specialNumber !== undefined && entry.numbers.includes(draw.specialNumber) ? 1 : 0;
    const misses = entry.numbers.length - hitsMain - hitSpecial;

    const levelCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };

    for (let mHit = 0; mHit <= Math.min(hitsMain, 7); mHit++) {
      for (let sHit = 0; sHit <= hitSpecial; sHit++) {
        const missNeed = 7 - mHit - sHit;
        if (missNeed < 0 || missNeed > misses) continue;
        const ways = comb(hitsMain, mHit) * comb(hitSpecial, sHit) * comb(misses, missNeed);
        if (ways === 0) continue;

        let level = 0;
        if (mHit === 7) level = 1;
        else if (mHit === 6 && sHit === 1) level = 2;
        else if (mHit === 6 && sHit === 0) level = 3;
        else if (mHit === 5 && sHit === 1) level = 4;
        else if (mHit === 5 && sHit === 0) level = 5;
        else if (mHit === 4 && sHit === 1) level = 6;
        else if (mHit === 4 && sHit === 0) level = 7;

        if (level > 0) levelCounts[level] += ways;
      }
    }

    const qlcNames: Record<number, string> = {
      1: '一等奖',
      2: '二等奖',
      3: '三等奖',
      4: '四等奖',
      5: '五等奖',
      6: '六等奖',
      7: '七等奖',
    };
    for (let lvl = 1; lvl <= 7; lvl++) {
      if (levelCounts[lvl] <= 0) continue;
      const isFloating = lvl <= 3;
      const unitPrize = isFloating ? (draw.floatingPrizes[String(lvl)] ?? 0) : QLC_FIXED_PRIZES[lvl];
      tiers.push(buildTier(`qlc_${lvl}`, qlcNames[lvl], levelCounts[lvl], entry.multiple, unitPrize, isFloating));
    }
  } else if (entry.lotteryType === 'qxc') {
    let dp = [1, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i++) {
      const hit = entry.positions[i].includes(draw.mainNumbers[i]) ? 1 : 0;
      const miss = entry.positions[i].length - hit;
      const next = [0, 0, 0, 0, 0, 0, 0];
      for (let f = 0; f <= i; f++) {
        if (dp[f] === 0) continue;
        next[f + 1] += dp[f] * hit;
        next[f] += dp[f] * miss;
      }
      dp = next;
    }

    const hit7 = entry.positions[6].includes(draw.mainNumbers[6]) ? 1 : 0;
    const miss7 = entry.positions[6].length - hit7;

    const levelCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    const mapQxc = (f: number, b: boolean): number => {
      if (f === 6 && b) return 1;
      if (f === 6 && !b) return 2;
      if (f === 5 && b) return 3;
      if ((f === 5 && !b) || (f === 4 && b)) return 4;
      if ((f === 4 && !b) || (f === 3 && b)) return 5;
      if ((f === 3 && !b) || (b && f <= 2)) return 6;
      return 0;
    };

    for (let f = 0; f <= 6; f++) {
      if (dp[f] === 0) continue;
      if (hit7 > 0) {
        const lvl = mapQxc(f, true);
        if (lvl > 0) levelCounts[lvl] += dp[f] * hit7;
      }
      if (miss7 > 0) {
        const lvl = mapQxc(f, false);
        if (lvl > 0) levelCounts[lvl] += dp[f] * miss7;
      }
    }

    const qxcNames: Record<number, string> = {
      1: '一等奖',
      2: '二等奖',
      3: '三等奖',
      4: '四等奖',
      5: '五等奖',
      6: '六等奖',
    };
    for (let lvl = 1; lvl <= 6; lvl++) {
      if (levelCounts[lvl] <= 0) continue;
      const isFloating = lvl <= 2;
      const unitPrize = isFloating ? (draw.floatingPrizes[String(lvl)] ?? 0) : QXC_FIXED_PRIZES[lvl];
      tiers.push(buildTier(`qxc_${lvl}`, qxcNames[lvl], levelCounts[lvl], entry.multiple, unitPrize, isFloating));
    }
  }

  const totalGross = roundMoney(tiers.reduce((s, t) => s + t.grossAmount, 0));
  const totalTax = roundMoney(tiers.reduce((s, t) => s + t.taxAmount, 0));
  const totalNet = roundMoney(tiers.reduce((s, t) => s + t.netAmount, 0));

  return {
    entry,
    bets,
    cost,
    tiers,
    totalGross,
    totalTax,
    totalNet,
    isWinner: tiers.length > 0,
  };
}

export function calculateExtTicketSetPrize(
  entries: ExtTicketEntry[],
  draw: ExtDrawRecord,
): ExtCheckSummary {
  const results = entries.map((e) => calculateExtEntryPrize(e, draw));
  const tierMap = new Map<string, ExtPrizeTierSummary>();

  for (const r of results) {
    for (const t of r.tiers) {
      const existing = tierMap.get(t.key);
      if (!existing) {
        tierMap.set(t.key, { ...t });
      } else {
        existing.totalCount += t.totalCount;
        existing.grossAmount = roundMoney(existing.grossAmount + t.grossAmount);
        existing.taxAmount = roundMoney(existing.taxAmount + t.taxAmount);
        existing.netAmount = roundMoney(existing.netAmount + t.netAmount);
      }
    }
  }

  const aggregatedTiers = Array.from(tierMap.values());
  const totalBets = results.reduce((s, r) => s + r.bets * r.entry.multiple, 0);
  const totalCost = results.reduce((s, r) => s + r.cost, 0);
  const totalGross = roundMoney(results.reduce((s, r) => s + r.totalGross, 0));
  const totalTax = roundMoney(results.reduce((s, r) => s + r.totalTax, 0));
  const totalNet = roundMoney(results.reduce((s, r) => s + r.totalNet, 0));
  const floatingPrizeMissing = aggregatedTiers.some(
    (t) => t.isFloating && t.totalCount > 0 && t.unitPrize === 0,
  );

  return {
    draw,
    entries: results,
    aggregatedTiers,
    totalBets,
    totalCost,
    totalGross,
    totalTax,
    totalNet,
    isWinner: aggregatedTiers.length > 0,
    floatingPrizeMissing,
  };
}
