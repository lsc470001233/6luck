import { BET_UNIT_PRICE, calcUnitTax, comb } from './ssq';
import type {
  DigitCheckSummary,
  DigitDrawRecord,
  DigitEntryCheckResult,
  DigitLotteryType,
  DigitPlayMode,
  DigitTicketEntry,
} from './types';

export const DIGIT_PRIZES = {
  direct3: 1040,
  group3: 346,
  group6: 173,
  direct5: 100000,
} as const;

export const DIGIT_GAME_META: Record<
  DigitLotteryType,
  { name: string; shortName: string; length: 3 | 5; positionLabels: string[]; supportsGroup: boolean }
> = {
  fc3d: {
    name: '福彩 3D',
    shortName: '福彩3D',
    length: 3,
    positionLabels: ['百位', '十位', '个位'],
    supportsGroup: true,
  },
  pl3: {
    name: '体彩排列 3',
    shortName: '排列3',
    length: 3,
    positionLabels: ['百位', '十位', '个位'],
    supportsGroup: true,
  },
  pl5: {
    name: '体彩排列 5',
    shortName: '排列5',
    length: 5,
    positionLabels: ['万位', '千位', '百位', '十位', '个位'],
    supportsGroup: false,
  },
};

export function getDigitModeLabel(mode: DigitPlayMode): string {
  if (mode === 'direct') return '直选';
  if (mode === 'group3') return '组选三';
  return '组选六';
}

function isValidDigitArray(arr: number[]): boolean {
  return (
    arr.length > 0 &&
    new Set(arr).size === arr.length &&
    arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 9)
  );
}

export function validateDigitTicket(entry: DigitTicketEntry): string | null {
  const meta = DIGIT_GAME_META[entry.lotteryType];
  if (!meta) return '未知的数字彩类型';

  if (!Number.isInteger(entry.multiple) || entry.multiple < 1 || entry.multiple > 99) {
    return '倍数必须为 1 到 99 之间的整数';
  }

  if (entry.mode === 'direct') {
    if (!Array.isArray(entry.positions) || entry.positions.length !== meta.length) {
      return `${meta.name}直选必须包含 ${meta.length} 个数位`;
    }
    for (let i = 0; i < meta.length; i++) {
      if (!isValidDigitArray(entry.positions[i] ?? [])) {
        return `${meta.positionLabels[i]}请至少选择 1 个 0–9 的不重复数字`;
      }
    }
    return null;
  }

  if (!meta.supportsGroup) {
    return `${meta.name}仅支持直选玩法`;
  }

  const nums = entry.positions?.[0] ?? [];
  if (!isValidDigitArray(nums)) {
    return '请选择 0–9 之间不重复的数字';
  }

  if (entry.mode === 'group3' && (nums.length < 2 || nums.length > 10)) {
    return '组选三需选择 2–10 个不重复数字';
  }
  if (entry.mode === 'group6' && (nums.length < 3 || nums.length > 10)) {
    return '组选六需选择 3–10 个不重复数字';
  }

  return null;
}

export function countDigitTicketBets(entry: DigitTicketEntry): number {
  if (entry.mode === 'direct') {
    return entry.positions.reduce((acc, pos) => acc * pos.length, 1);
  }
  const n = entry.positions[0]?.length ?? 0;
  if (entry.mode === 'group3') {
    return n >= 2 ? n * (n - 1) : 0;
  }
  return comb(n, 3);
}

export function calculateDigitEntryPrize(
  entry: DigitTicketEntry,
  draw: Pick<DigitDrawRecord, 'lotteryType' | 'digits'>,
): DigitEntryCheckResult {
  const err = validateDigitTicket(entry);
  if (err) throw new Error(err);

  const meta = DIGIT_GAME_META[entry.lotteryType];
  if (draw.digits.length !== meta.length) {
    throw new Error(`开奖号码位数不匹配（应为 ${meta.length} 位）`);
  }

  const bets = countDigitTicketBets(entry);
  const cost = bets * BET_UNIT_PRICE * entry.multiple;

  let baseWin = 0;
  let unitPrize = 0;
  let prizeLabel = getDigitModeLabel(entry.mode);

  if (entry.mode === 'direct') {
    const matched = draw.digits.every((d, idx) => entry.positions[idx].includes(d));
    if (matched) {
      baseWin = 1;
      unitPrize = meta.length === 5 ? DIGIT_PRIZES.direct5 : DIGIT_PRIZES.direct3;
      prizeLabel = meta.length === 5 ? '排列5直选奖' : '直选奖';
    }
  } else {
    const distinctDraw = Array.from(new Set(draw.digits));
    const pickedSet = new Set(entry.positions[0]);

    if (entry.mode === 'group3') {
      // 组三形态：开奖 3 位中恰有 2 个不同数字（不能是豹子也不能是三不同）
      if (distinctDraw.length === 2 && distinctDraw.every((d) => pickedSet.has(d))) {
        baseWin = 1;
        unitPrize = DIGIT_PRIZES.group3;
        prizeLabel = '组选三奖';
      }
    } else if (entry.mode === 'group6') {
      // 组六形态：开奖 3 位数字各不相同
      if (distinctDraw.length === 3 && distinctDraw.every((d) => pickedSet.has(d))) {
        baseWin = 1;
        unitPrize = DIGIT_PRIZES.group6;
        prizeLabel = '组选六奖';
      }
    }
  }

  const winCount = baseWin * entry.multiple;
  const unitTax = calcUnitTax(unitPrize);
  const grossAmount = unitPrize * winCount;
  const taxAmount = unitTax * winCount;
  const netAmount = grossAmount - taxAmount;

  return {
    entry,
    bets,
    cost,
    prizeLabel,
    winCount,
    unitPrize,
    unitTax,
    grossAmount,
    taxAmount,
    netAmount,
    isWinner: winCount > 0,
  };
}

export function calculateDigitTicketSetPrize(
  entries: DigitTicketEntry[],
  draw: DigitDrawRecord,
): DigitCheckSummary {
  const results = entries.map((e) => calculateDigitEntryPrize(e, draw));
  const totalBets = results.reduce((sum, r) => sum + r.bets * r.entry.multiple, 0);
  const totalCost = results.reduce((sum, r) => sum + r.cost, 0);
  const totalGross = results.reduce((sum, r) => sum + r.grossAmount, 0);
  const totalTax = results.reduce((sum, r) => sum + r.taxAmount, 0);
  const totalNet = results.reduce((sum, r) => sum + r.netAmount, 0);

  return {
    draw,
    entries: results,
    totalBets,
    totalCost,
    totalGross,
    totalTax,
    totalNet,
    isWinner: totalGross > 0,
  };
}

/**
 * 快捷文本粘贴（每行一注）
 * 示例：
 *   9 5 7
 *   957 x2
 *   组三 5 8
 *   组六 1 5 8 x3
 *   9 5 7 1 5
 */
export function parseDigitQuickText(
  text: string,
  lotteryType: DigitLotteryType,
): { entries: DigitTicketEntry[]; errors: string[] } {
  const meta = DIGIT_GAME_META[lotteryType];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entries: DigitTicketEntry[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    let multiple = 1;
    let body = line;
    let mode: DigitPlayMode = 'direct';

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

    if (meta.supportsGroup) {
      if (/组三|组选三|组选3/.test(body)) {
        mode = 'group3';
        body = body.replace(/组三|组选三|组选3/g, '').trim();
      } else if (/组六|组选六|组选6/.test(body)) {
        mode = 'group6';
        body = body.replace(/组六|组选六|组选6/g, '').trim();
      }
    }

    const digits = (body.match(/\d/g) ?? []).map(Number);

    let entry: DigitTicketEntry;
    if (mode === 'direct') {
      if (digits.length !== meta.length) {
        errors.push(`第 ${idx + 1} 行直选需要 ${meta.length} 位数字`);
        return;
      }
      entry = {
        lotteryType,
        mode: 'direct',
        positions: digits.map((d) => [d]),
        multiple,
      };
    } else {
      const unique = Array.from(new Set(digits)).sort((a, b) => a - b);
      entry = {
        lotteryType,
        mode,
        positions: [unique],
        multiple,
      };
    }

    const err = validateDigitTicket(entry);
    if (err) {
      errors.push(`第 ${idx + 1} 行：${err}`);
    } else {
      entries.push(entry);
    }
  });

  return { entries, errors };
}
