export interface NumberStat {
  num: number;
  count: number;
  omission: number; // 当前遗漏期数（最近一次开出距今间隔期数；0 表示最新一期刚开出）
  rate: number;     // 出现频率 (0..1)
}

export interface ZoneStats {
  totalDraws: number;
  items: NumberStat[];
  hot: NumberStat[];  // 出现次数最多的前 5 个
  cold: NumberStat[]; // 出现次数最少（同次按遗漏更大优先）的前 5 个
}

/**
 * 计算某个号球区间在给定历史开奖序列（按期号倒序，索引 0 为最新一期）中的频次与当前遗漏期数
 */
export function computeZoneStats(
  drawNumberLists: number[][],
  minNum: number,
  maxNum: number,
): ZoneStats {
  const totalDraws = drawNumberLists.length;
  const counts = new Map<number, number>();
  const omissions = new Map<number, number>();

  for (let n = minNum; n <= maxNum; n++) {
    counts.set(n, 0);
    omissions.set(n, totalDraws);
  }

  drawNumberLists.forEach((nums, drawIdx) => {
    const uniqueInDraw = new Set(nums);
    for (const n of uniqueInDraw) {
      if (n < minNum || n > maxNum) continue;
      counts.set(n, (counts.get(n) ?? 0) + 1);
      if ((omissions.get(n) ?? totalDraws) === totalDraws) {
        omissions.set(n, drawIdx);
      }
    }
  });

  const items: NumberStat[] = [];
  for (let n = minNum; n <= maxNum; n++) {
    const count = counts.get(n) ?? 0;
    const omission = omissions.get(n) ?? totalDraws;
    items.push({
      num: n,
      count,
      omission,
      rate: totalDraws > 0 ? count / totalDraws : 0,
    });
  }

  const hot = [...items]
    .sort((a, b) => b.count - a.count || a.omission - b.omission || a.num - b.num)
    .slice(0, 5);

  const cold = [...items]
    .sort((a, b) => a.count - b.count || b.omission - a.omission || a.num - b.num)
    .slice(0, 5);

  return { totalDraws, items, hot, cold };
}
