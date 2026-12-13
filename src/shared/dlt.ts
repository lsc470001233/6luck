import { calcUnitTax, comb } from './ssq';
import type {
  DltCheckSummary,
  DltDrawRecord,
  DltEntryCheckResult,
  DltPrizeLevel,
  DltPrizeTierSummary,
  DltTicketEntry,
} from './types';

export const DLT_FRONT_MIN = 1;
export const DLT_FRONT_MAX = 35;
export const DLT_BACK_MIN = 1;
export const DLT_BACK_MAX = 12;
export const DLT_BASE_PRICE = 2;
export const DLT_ADD_PRICE = 3;
export const DLT_POOL_BOOST_THRESHOLD = 800_000_000; // 8 亿元奖池门槛

export const DLT_PRIZE_LABELS: Record<DltPrizeLevel, string> = {
  1: '一等奖',
  2: '二等奖',
  3: '三等奖',
  4: '四等奖',
  5: '五等奖',
  6: '六等奖',
  7: '七等奖',
};

export const DLT_FIXED_PRIZES_STANDARD: Record<3 | 4 | 5 | 6 | 7, number> = {
  3: 5000,
  4: 300,
  5: 150,
  6: 15,
  7: 5,
};

export const DLT_FIXED_PRIZES_BOOSTED: Record<3 | 4 | 5 | 6 | 7, number> = {
  3: 6666,
  4: 380,
  5: 200,
  6: 18,
  7: 7,
};

export function getDefaultDltFixedPrizes(poolMoney: number): Record<3 | 4 | 5 | 6 | 7, number> {
  return poolMoney >= DLT_POOL_BOOST_THRESHOLD
    ? { ...DLT_FIXED_PRIZES_BOOSTED }
    : { ...DLT_FIXED_PRIZES_STANDARD };
}

function hasDuplicates(arr: number[]): boolean {
  return new Set(arr).size !== arr.length;
}

function inRange(arr: number[], min: number, max: number): boolean {
  return arr.every((n) => Number.isInteger(n) && n >= min && n <= max);
}

/**
 * 校验单条超级大乐透投注数据
 */
export function validateDltTicket(entry: DltTicketEntry): string | null {
  if (!Number.isInteger(entry.multiple) || entry.multiple < 1 || entry.multiple > 99) {
    return '倍数必须为 1 到 99 之间的整数';
  }

  if (entry.type === 'single') {
    if (entry.fronts.length !== 5) return '大乐透单式前区必须选择 5 个号码';
    if (!inRange(entry.fronts, DLT_FRONT_MIN, DLT_FRONT_MAX)) return '前区号码必须在 01–35 之间';
    if (hasDuplicates(entry.fronts)) return '前区号码不能重复';
    if (entry.backs.length !== 2) return '大乐透单式后区必须选择 2 个号码';
    if (!inRange(entry.backs, DLT_BACK_MIN, DLT_BACK_MAX)) return '后区号码必须在 01–12 之间';
    if (hasDuplicates(entry.backs)) return '后区号码不能重复';
    return null;
  }

  if (entry.type === 'multiple') {
    if (entry.fronts.length < 5 || entry.fronts.length > 18) {
      return '大乐透复式前区数量需在 5–18 个之间';
    }
    if (!inRange(entry.fronts, DLT_FRONT_MIN, DLT_FRONT_MAX)) return '前区号码必须在 01–35 之间';
    if (hasDuplicates(entry.fronts)) return '前区号码不能重复';
    if (entry.backs.length < 2 || entry.backs.length > 12) {
      return '大乐透复式后区数量需在 2–12 个之间';
    }
    if (!inRange(entry.backs, DLT_BACK_MIN, DLT_BACK_MAX)) return '后区号码必须在 01–12 之间';
    if (hasDuplicates(entry.backs)) return '后区号码不能重复';
    return null;
  }

  if (entry.type === 'dantuo') {
    if (entry.frontDan.length < 1 || entry.frontDan.length > 4) {
      return '大乐透胆拖前区胆码需在 1–4 个之间';
    }
    if (entry.frontTuo.length < 2) {
      return '大乐透胆拖前区拖码至少选择 2 个';
    }
    if (entry.frontDan.length + entry.frontTuo.length < 6) {
      return '前区胆码与拖码总数至少为 6 个';
    }
    if (entry.frontDan.length + entry.frontTuo.length > 18) {
      return '前区胆码与拖码总数不能超过 18 个';
    }
    if (!inRange(entry.frontDan, DLT_FRONT_MIN, DLT_FRONT_MAX) || !inRange(entry.frontTuo, DLT_FRONT_MIN, DLT_FRONT_MAX)) {
      return '前区号码必须在 01–35 之间';
    }
    if (hasDuplicates(entry.frontDan) || hasDuplicates(entry.frontTuo)) {
      return '前区胆码或拖码存在重复';
    }
    const fDanSet = new Set(entry.frontDan);
    if (entry.frontTuo.some((n) => fDanSet.has(n))) {
      return '前区胆码与拖码不能有相同号码';
    }

    if (entry.backDan.length > 1) {
      return '大乐透胆拖后区胆码最多选择 1 个（也可不选）';
    }
    if (entry.backDan.length + entry.backTuo.length < 2) {
      return '后区胆码与拖码总数至少为 2 个';
    }
    if (entry.backDan.length + entry.backTuo.length > 12) {
      return '后区胆码与拖码总数不能超过 12 个';
    }
    if (!inRange(entry.backDan, DLT_BACK_MIN, DLT_BACK_MAX) || !inRange(entry.backTuo, DLT_BACK_MIN, DLT_BACK_MAX)) {
      return '后区号码必须在 01–12 之间';
    }
    if (hasDuplicates(entry.backDan) || hasDuplicates(entry.backTuo)) {
      return '后区胆码或拖码存在重复';
    }
    const bDanSet = new Set(entry.backDan);
    if (entry.backTuo.some((n) => bDanSet.has(n))) {
      return '后区胆码与拖码不能有相同号码';
    }
    return null;
  }

  return '未知的玩法类型';
}

export function countDltTicketBets(entry: DltTicketEntry): number {
  if (entry.type === 'single') return 1;
  if (entry.type === 'multiple') {
    return comb(entry.fronts.length, 5) * comb(entry.backs.length, 2);
  }
  const needFront = 5 - entry.frontDan.length;
  const needBack = 2 - entry.backDan.length;
  return comb(entry.frontTuo.length, needFront) * comb(entry.backTuo.length, needBack);
}

/**
 * 2026 超级大乐透 7 奖级（13 个中奖条件）映射
 */
function getDltPrizeLevel(frontHits: number, backHits: number): DltPrizeLevel | null {
  if (frontHits === 5 && backHits === 2) return 1;
  if (frontHits === 5 && backHits === 1) return 2;
  if ((frontHits === 5 && backHits === 0) || (frontHits === 4 && backHits === 2)) return 3;
  if (frontHits === 4 && backHits === 1) return 4;
  if ((frontHits === 4 && backHits === 0) || (frontHits === 3 && backHits === 2)) return 5;
  if ((frontHits === 3 && backHits === 1) || (frontHits === 2 && backHits === 2)) return 6;
  if (
    (frontHits === 3 && backHits === 0) ||
    (frontHits === 2 && backHits === 1) ||
    (frontHits === 1 && backHits === 2) ||
    (frontHits === 0 && backHits === 2)
  ) {
    return 7;
  }
  return null;
}

function buildDltTierSummary(
  level: DltPrizeLevel,
  baseCount: number,
  multiple: number,
  additional: boolean,
  draw: Pick<
    DltDrawRecord,
    'prize1Amount' | 'prize1AddAmount' | 'prize2Amount' | 'prize2AddAmount' | 'fixedPrizes' | 'poolMoney'
  >,
): DltPrizeTierSummary {
  const fixedDefaults = getDefaultDltFixedPrizes(draw.poolMoney);
  const unitBasePrize =
    level === 1
      ? draw.prize1Amount
      : level === 2
        ? draw.prize2Amount
        : (draw.fixedPrizes?.[level] || fixedDefaults[level]);

  const unitAddPrize =
    additional && level === 1
      ? draw.prize1AddAmount || Math.round(draw.prize1Amount * 0.8)
      : additional && level === 2
        ? draw.prize2AddAmount || Math.round(draw.prize2Amount * 0.8)
        : 0;

  const unitTotalPrize = unitBasePrize + unitAddPrize;
  const unitTax = calcUnitTax(unitTotalPrize);
  const unitAfterTax = unitTotalPrize - unitTax;
  const totalCount = baseCount * multiple;

  return {
    level,
    label: DLT_PRIZE_LABELS[level],
    baseCount,
    totalCount,
    unitBasePrize,
    unitAddPrize,
    unitTotalPrize,
    unitTax,
    unitAfterTax,
    grossAmount: unitTotalPrize * totalCount,
    taxAmount: unitTax * totalCount,
    netAmount: unitAfterTax * totalCount,
    isFloating: level === 1 || level === 2,
  };
}

export function calculateDltEntryPrize(
  entry: DltTicketEntry,
  draw: Pick<
    DltDrawRecord,
    | 'frontBalls'
    | 'backBalls'
    | 'prize1Amount'
    | 'prize1AddAmount'
    | 'prize2Amount'
    | 'prize2AddAmount'
    | 'fixedPrizes'
    | 'poolMoney'
  >,
): DltEntryCheckResult {
  const err = validateDltTicket(entry);
  if (err) throw new Error(err);

  const drawFrontSet = new Set(draw.frontBalls);
  const drawBackSet = new Set(draw.backBalls);

  let frontDan: number[] = [];
  let frontTuo: number[] = [];
  let backDan: number[] = [];
  let backTuo: number[] = [];

  if (entry.type === 'dantuo') {
    frontDan = [...entry.frontDan].sort((a, b) => a - b);
    frontTuo = [...entry.frontTuo].sort((a, b) => a - b);
    backDan = [...entry.backDan].sort((a, b) => a - b);
    backTuo = [...entry.backTuo].sort((a, b) => a - b);
  } else {
    frontTuo = [...entry.fronts].sort((a, b) => a - b);
    backTuo = [...entry.backs].sort((a, b) => a - b);
  }

  const hitFrontDan = frontDan.filter((n) => drawFrontSet.has(n));
  const hitFrontTuo = frontTuo.filter((n) => drawFrontSet.has(n));
  const hitFronts = [...hitFrontDan, ...hitFrontTuo].sort((a, b) => a - b);

  const hitBackDan = backDan.filter((n) => drawBackSet.has(n));
  const hitBackTuo = backTuo.filter((n) => drawBackSet.has(n));
  const hitBacks = [...hitBackDan, ...hitBackTuo].sort((a, b) => a - b);

  const hFDan = hitFrontDan.length;
  const hFTuo = hitFrontTuo.length;
  const mFTuo = frontTuo.length - hFTuo;
  const needFront = 5 - frontDan.length;

  const hBDan = hitBackDan.length;
  const hBTuo = hitBackTuo.length;
  const mBTuo = backTuo.length - hBTuo;
  const needBack = 2 - backDan.length;

  const baseCounts: Record<DltPrizeLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };

  for (let fHit = 0; fHit <= Math.min(hFTuo, needFront); fHit++) {
    const fMiss = needFront - fHit;
    if (fMiss < 0 || fMiss > mFTuo) continue;
    const frontWays = comb(hFTuo, fHit) * comb(mFTuo, fMiss);
    if (frontWays === 0) continue;

    for (let bHit = 0; bHit <= Math.min(hBTuo, needBack); bHit++) {
      const bMiss = needBack - bHit;
      if (bMiss < 0 || bMiss > mBTuo) continue;
      const backWays = comb(hBTuo, bHit) * comb(mBTuo, bMiss);
      if (backWays === 0) continue;

      const level = getDltPrizeLevel(hFDan + fHit, hBDan + bHit);
      if (level) {
        baseCounts[level] += frontWays * backWays;
      }
    }
  }

  const tiers: DltPrizeTierSummary[] = [];
  for (const level of [1, 2, 3, 4, 5, 6, 7] as DltPrizeLevel[]) {
    if (baseCounts[level] > 0) {
      tiers.push(buildDltTierSummary(level, baseCounts[level], entry.multiple, entry.additional, draw));
    }
  }

  const bets = countDltTicketBets(entry);
  const unitPrice = entry.additional ? DLT_ADD_PRICE : DLT_BASE_PRICE;
  const cost = bets * unitPrice * entry.multiple;
  const totalGross = tiers.reduce((sum, t) => sum + t.grossAmount, 0);
  const totalTax = tiers.reduce((sum, t) => sum + t.taxAmount, 0);
  const totalNet = tiers.reduce((sum, t) => sum + t.netAmount, 0);

  return {
    entry,
    bets,
    cost,
    hitFronts,
    hitFrontDan,
    hitBacks,
    hitBackDan,
    tiers,
    totalGross,
    totalTax,
    totalNet,
    isWinner: tiers.length > 0,
  };
}

export function calculateDltTicketSetPrize(
  entries: DltTicketEntry[],
  draw: DltDrawRecord,
): DltCheckSummary {
  const results = entries.map((e) => calculateDltEntryPrize(e, draw));

  const tierMap = new Map<DltPrizeLevel, DltPrizeTierSummary>();
  for (const r of results) {
    for (const tier of r.tiers) {
      const existing = tierMap.get(tier.level);
      if (!existing) {
        tierMap.set(tier.level, { ...tier });
      } else {
        existing.baseCount += tier.baseCount;
        existing.totalCount += tier.totalCount;
        existing.grossAmount += tier.grossAmount;
        existing.taxAmount += tier.taxAmount;
        existing.netAmount += tier.netAmount;
        // 若混合了追加与非追加注，汇总行按总额累加即可
      }
    }
  }

  const aggregatedTiers = ([1, 2, 3, 4, 5, 6, 7] as DltPrizeLevel[])
    .map((lvl) => tierMap.get(lvl))
    .filter((t): t is DltPrizeTierSummary => Boolean(t));

  const totalBets = results.reduce((sum, r) => sum + r.bets * r.entry.multiple, 0);
  const totalCost = results.reduce((sum, r) => sum + r.cost, 0);
  const totalGross = results.reduce((sum, r) => sum + r.totalGross, 0);
  const totalTax = results.reduce((sum, r) => sum + r.totalTax, 0);
  const totalNet = results.reduce((sum, r) => sum + r.totalNet, 0);
  const floatingPrizeMissing = aggregatedTiers.some(
    (t) => t.isFloating && t.totalCount > 0 && t.unitBasePrize === 0,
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

/**
 * 解析大乐透快捷文本粘贴（每行一注，支持“追加”与倍数）
 * 示例：
 *   01 08 15 23 31 + 03 09
 *   01,08,15,23,31 | 03 09 追加 x2
 */
export function parseDltQuickText(text: string): { entries: DltTicketEntry[]; errors: string[] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: DltTicketEntry[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    let multiple = 1;
    let additional = false;
    let body = line;

    if (/追加/.test(body)) {
      additional = true;
      body = body.replace(/追加/g, '').trim();
    }

    const multMatch = body.match(/(?:[xX×*]|倍)\s*(\d+)\s*$/);
    if (multMatch) {
      multiple = Number(multMatch[1]);
      body = body.slice(0, multMatch.index).trim();
    } else {
      const suffixMatch = body.match(/(\d+)\s*倍\s*$/);
      if (suffixMatch) {
        multiple = Number(suffixMatch[1]);
        body = body.slice(0, suffixMatch.index).trim();
      }
    }

    const parts = body.split(/[+|：:]/).map((p) => p.trim()).filter(Boolean);
    let fronts: number[] = [];
    let backs: number[] = [];

    if (parts.length === 2) {
      fronts = (parts[0].match(/\d+/g) ?? []).map(Number);
      backs = (parts[1].match(/\d+/g) ?? []).map(Number);
    } else {
      const nums = (body.match(/\d+/g) ?? []).map(Number);
      if (nums.length === 7) {
        fronts = nums.slice(0, 5);
        backs = nums.slice(5, 7);
      } else {
        errors.push(`第 ${idx + 1} 行格式无法识别，请用 + 或 | 分隔前区和后区`);
        return;
      }
    }

    const entry: DltTicketEntry =
      fronts.length === 5 && backs.length === 2
        ? {
            type: 'single',
            fronts: fronts.sort((a, b) => a - b),
            backs: backs.sort((a, b) => a - b),
            multiple,
            additional,
          }
        : {
            type: 'multiple',
            fronts: fronts.sort((a, b) => a - b),
            backs: backs.sort((a, b) => a - b),
            multiple,
            additional,
          };

    const err = validateDltTicket(entry);
    if (err) {
      errors.push(`第 ${idx + 1} 行：${err}`);
    } else {
      entries.push(entry);
    }
  });

  return { entries, errors };
}
