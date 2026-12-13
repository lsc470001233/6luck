import type {
  CheckSummary,
  DrawRecord,
  EntryCheckResult,
  PrizeLevel,
  PrizeTierSummary,
  TicketEntry,
} from './types';

export const RED_MIN = 1;
export const RED_MAX = 33;
export const BLUE_MIN = 1;
export const BLUE_MAX = 16;
export const BET_UNIT_PRICE = 2;
export const TAX_THRESHOLD = 10000;
export const TAX_RATE = 0.2;

export const PRIZE_LABELS: Record<PrizeLevel, string> = {
  1: '一等奖',
  2: '二等奖',
  3: '三等奖',
  4: '四等奖',
  5: '五等奖',
  6: '六等奖',
};

export const FIXED_PRIZES: Record<3 | 4 | 5 | 6, number> = {
  3: 3000,
  4: 200,
  5: 10,
  6: 5,
};

/**
 * 组合数 C(n, k)
 */
export function comb(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  if (k === 0 || k === n) return 1;
  const r = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= r; i++) {
    result = (result * (n - r + i)) / i;
  }
  return Math.round(result);
}

export function formatBall(n: number): string {
  return String(n).padStart(2, '0');
}

function hasDuplicates(arr: number[]): boolean {
  return new Set(arr).size !== arr.length;
}

function inRange(arr: number[], min: number, max: number): boolean {
  return arr.every((n) => Number.isInteger(n) && n >= min && n <= max);
}

/**
 * 校验单条投注数据，合法返回 null，否则返回错误原因
 */
export function validateTicket(entry: TicketEntry): string | null {
  if (!Number.isInteger(entry.multiple) || entry.multiple < 1 || entry.multiple > 99) {
    return '倍数必须为 1 到 99 之间的整数';
  }

  if (entry.type === 'single') {
    if (entry.reds.length !== 6) return '单式玩法必须选择 6 个红球';
    if (!inRange(entry.reds, RED_MIN, RED_MAX)) return '红球号码必须在 01–33 之间';
    if (hasDuplicates(entry.reds)) return '红球号码不能重复';
    if (!Number.isInteger(entry.blue) || entry.blue < BLUE_MIN || entry.blue > BLUE_MAX) {
      return '蓝球号码必须在 01–16 之间';
    }
    return null;
  }

  if (entry.type === 'multiple') {
    if (entry.reds.length < 6 || entry.reds.length > 20) {
      return '复式玩法红球数量需在 6–20 个之间';
    }
    if (!inRange(entry.reds, RED_MIN, RED_MAX)) return '红球号码必须在 01–33 之间';
    if (hasDuplicates(entry.reds)) return '红球号码不能重复';
    if (entry.blues.length < 1 || entry.blues.length > 16) {
      return '复式玩法蓝球数量需在 1–16 个之间';
    }
    if (!inRange(entry.blues, BLUE_MIN, BLUE_MAX)) return '蓝球号码必须在 01–16 之间';
    if (hasDuplicates(entry.blues)) return '蓝球号码不能重复';
    if (entry.reds.length === 6 && entry.blues.length === 1) {
      // 允许 6+1 复式退化为单式计算
      return null;
    }
    return null;
  }

  if (entry.type === 'dantuo') {
    if (entry.redDan.length < 1 || entry.redDan.length > 5) {
      return '胆拖玩法红球胆码需在 1–5 个之间';
    }
    if (entry.redTuo.length < 2) {
      return '胆拖玩法红球拖码至少选择 2 个';
    }
    if (entry.redDan.length + entry.redTuo.length < 7) {
      return '胆拖玩法红球胆码与拖码总数至少为 7 个';
    }
    if (entry.redDan.length + entry.redTuo.length > 20) {
      return '胆拖玩法红球胆码与拖码总数不能超过 20 个';
    }
    if (!inRange(entry.redDan, RED_MIN, RED_MAX) || !inRange(entry.redTuo, RED_MIN, RED_MAX)) {
      return '红球号码必须在 01–33 之间';
    }
    if (hasDuplicates(entry.redDan) || hasDuplicates(entry.redTuo)) {
      return '胆码或拖码中存在重复红球';
    }
    const danSet = new Set(entry.redDan);
    if (entry.redTuo.some((n) => danSet.has(n))) {
      return '红球胆码与拖码不能有相同号码';
    }
    if (entry.blues.length < 1 || entry.blues.length > 16) {
      return '蓝球数量需在 1–16 个之间';
    }
    if (!inRange(entry.blues, BLUE_MIN, BLUE_MAX)) return '蓝球号码必须在 01–16 之间';
    if (hasDuplicates(entry.blues)) return '蓝球号码不能重复';
    return null;
  }

  return '未知的玩法类型';
}

/**
 * 计算单条投注的单倍注数
 */
export function countTicketBets(entry: TicketEntry): number {
  if (entry.type === 'single') return 1;
  if (entry.type === 'multiple') {
    return comb(entry.reds.length, 6) * entry.blues.length;
  }
  const needFromTuo = 6 - entry.redDan.length;
  return comb(entry.redTuo.length, needFromTuo) * entry.blues.length;
}

/**
 * 依据单注奖金计算单注个税：单注超过 10,000 元按 20% 扣缴偶然所得税
 */
export function calcUnitTax(unitPrize: number): number {
  if (unitPrize <= TAX_THRESHOLD) return 0;
  return Math.round(unitPrize * TAX_RATE);
}

function getPrizeLevel(redHits: number, blueHit: boolean): PrizeLevel | null {
  if (redHits === 6 && blueHit) return 1;
  if (redHits === 6 && !blueHit) return 2;
  if (redHits === 5 && blueHit) return 3;
  if ((redHits === 5 && !blueHit) || (redHits === 4 && blueHit)) return 4;
  if ((redHits === 4 && !blueHit) || (redHits === 3 && blueHit)) return 5;
  if (blueHit && redHits <= 2) return 6;
  return null;
}

function buildTierSummary(
  level: PrizeLevel,
  baseCount: number,
  multiple: number,
  draw: Pick<DrawRecord, 'prize1Amount' | 'prize2Amount'>,
): PrizeTierSummary {
  const unitPrize =
    level === 1
      ? draw.prize1Amount
      : level === 2
        ? draw.prize2Amount
        : FIXED_PRIZES[level];
  const unitTax = calcUnitTax(unitPrize);
  const unitAfterTax = unitPrize - unitTax;
  const totalCount = baseCount * multiple;

  return {
    level,
    label: PRIZE_LABELS[level],
    baseCount,
    totalCount,
    unitPrize,
    unitTax,
    unitAfterTax,
    grossAmount: unitPrize * totalCount,
    taxAmount: unitTax * totalCount,
    netAmount: unitAfterTax * totalCount,
    isFloating: level === 1 || level === 2,
  };
}

/**
 * 计算单条投注（支持单式 / 复式 / 胆拖）的中奖明细
 */
export function calculateEntryPrize(
  entry: TicketEntry,
  draw: Pick<DrawRecord, 'redBalls' | 'blueBall' | 'prize1Amount' | 'prize2Amount'>,
): EntryCheckResult {
  const err = validateTicket(entry);
  if (err) {
    throw new Error(err);
  }

  const drawRedSet = new Set(draw.redBalls);

  // 统一归约为红胆 + 红拖 + 蓝球集合
  let redDan: number[] = [];
  let redTuo: number[] = [];
  let blues: number[] = [];

  if (entry.type === 'single') {
    redTuo = [...entry.reds].sort((a, b) => a - b);
    blues = [entry.blue];
  } else if (entry.type === 'multiple') {
    redTuo = [...entry.reds].sort((a, b) => a - b);
    blues = [...entry.blues].sort((a, b) => a - b);
  } else {
    redDan = [...entry.redDan].sort((a, b) => a - b);
    redTuo = [...entry.redTuo].sort((a, b) => a - b);
    blues = [...entry.blues].sort((a, b) => a - b);
  }

  const hitRedDan = redDan.filter((n) => drawRedSet.has(n));
  const hitRedTuo = redTuo.filter((n) => drawRedSet.has(n));
  const hitReds = [...hitRedDan, ...hitRedTuo].sort((a, b) => a - b);
  const hitBlues = blues.filter((n) => n === draw.blueBall);

  const hDan = hitRedDan.length;
  const hTuo = hitRedTuo.length;
  const mTuo = redTuo.length - hTuo;
  const needFromTuo = 6 - redDan.length;

  const hitBlueCount = hitBlues.length; // 0 或 1
  const missBlueCount = blues.length - hitBlueCount;

  const baseCounts: Record<PrizeLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  for (let tuoHit = 0; tuoHit <= Math.min(hTuo, needFromTuo); tuoHit++) {
    const tuoMiss = needFromTuo - tuoHit;
    if (tuoMiss < 0 || tuoMiss > mTuo) continue;

    const redWays = comb(hTuo, tuoHit) * comb(mTuo, tuoMiss);
    if (redWays === 0) continue;

    const totalRedHits = hDan + tuoHit;

    if (hitBlueCount > 0) {
      const level = getPrizeLevel(totalRedHits, true);
      if (level) baseCounts[level] += redWays * hitBlueCount;
    }
    if (missBlueCount > 0) {
      const level = getPrizeLevel(totalRedHits, false);
      if (level) baseCounts[level] += redWays * missBlueCount;
    }
  }

  const tiers: PrizeTierSummary[] = [];
  for (const level of [1, 2, 3, 4, 5, 6] as PrizeLevel[]) {
    if (baseCounts[level] > 0) {
      tiers.push(buildTierSummary(level, baseCounts[level], entry.multiple, draw));
    }
  }

  const bets = countTicketBets(entry);
  const cost = bets * BET_UNIT_PRICE * entry.multiple;
  const totalGross = tiers.reduce((sum, t) => sum + t.grossAmount, 0);
  const totalTax = tiers.reduce((sum, t) => sum + t.taxAmount, 0);
  const totalNet = tiers.reduce((sum, t) => sum + t.netAmount, 0);

  return {
    entry,
    bets,
    cost,
    hitReds,
    hitRedDan,
    hitBlues,
    tiers,
    totalGross,
    totalTax,
    totalNet,
    isWinner: tiers.length > 0,
  };
}

/**
 * 批量计算整张彩票 / 多组号码的汇总中奖结果
 */
export function calculateTicketSetPrize(entries: TicketEntry[], draw: DrawRecord): CheckSummary {
  const results = entries.map((entry) => calculateEntryPrize(entry, draw));

  const tierMap = new Map<PrizeLevel, PrizeTierSummary>();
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
      }
    }
  }

  const aggregatedTiers = ([1, 2, 3, 4, 5, 6] as PrizeLevel[])
    .map((lvl) => tierMap.get(lvl))
    .filter((t): t is PrizeTierSummary => Boolean(t));

  const totalBets = results.reduce((sum, r) => sum + r.bets * r.entry.multiple, 0);
  const totalCost = results.reduce((sum, r) => sum + r.cost, 0);
  const totalGross = results.reduce((sum, r) => sum + r.totalGross, 0);
  const totalTax = results.reduce((sum, r) => sum + r.totalTax, 0);
  const totalNet = results.reduce((sum, r) => sum + r.totalNet, 0);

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

/**
 * 解析快捷文本粘贴（支持单式与复式，每行一注）
 * 示例：
 *   01 05 12 18 25 31 + 08
 *   01,05,12,18,25,31|08 x2
 *   01 05 12 18 25 31 33 + 08 12 *3
 */
export function parseQuickText(text: string): { entries: TicketEntry[]; errors: string[] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: TicketEntry[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    let multiple = 1;
    let body = line;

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
    let reds: number[] = [];
    let blues: number[] = [];

    if (parts.length === 2) {
      reds = (parts[0].match(/\d+/g) ?? []).map(Number);
      blues = (parts[1].match(/\d+/g) ?? []).map(Number);
    } else {
      const nums = (body.match(/\d+/g) ?? []).map(Number);
      if (nums.length === 7) {
        reds = nums.slice(0, 6);
        blues = [nums[6]];
      } else {
        errors.push(`第 ${idx + 1} 行格式无法识别，请用 + 或 | 分隔红球和蓝球`);
        return;
      }
    }

    const entry: TicketEntry =
      reds.length === 6 && blues.length === 1
        ? { type: 'single', reds: reds.sort((a, b) => a - b), blue: blues[0], multiple }
        : {
            type: 'multiple',
            reds: reds.sort((a, b) => a - b),
            blues: blues.sort((a, b) => a - b),
            multiple,
          };

    const err = validateTicket(entry);
    if (err) {
      errors.push(`第 ${idx + 1} 行：${err}`);
    } else {
      entries.push(entry);
    }
  });

  return { entries, errors };
}
