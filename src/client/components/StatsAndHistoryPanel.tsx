import { BarChart3, Flame, History, Snowflake } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatBall } from '../../shared/ssq';
import { computeZoneStats } from '../../shared/stats';
import type {
  DigitDrawRecord,
  DltDrawRecord,
  DrawRecord,
  ExtDrawRecord,
  LotteryType,
} from '../../shared/types';
import { Ball } from './Ball';

interface StatsAndHistoryPanelProps {
  lotteryType: LotteryType;
  ssqDraws: DrawRecord[];
  dltDraws: DltDrawRecord[];
  digitDraws: DigitDrawRecord[];
  extDraws: ExtDrawRecord[];
  onJumpToIssue: (issue: string) => void;
}

export function StatsAndHistoryPanel({
  lotteryType,
  ssqDraws,
  dltDraws,
  digitDraws,
  extDraws,
  onJumpToIssue,
}: StatsAndHistoryPanelProps) {
  const [subTab, setSubTab] = useState<'stats' | 'history'>('stats');
  const [sampleSize, setSampleSize] = useState<30 | 60>(30);

  const primaryStats = useMemo(() => {
    if (lotteryType === 'ssq') {
      const slice = ssqDraws.slice(0, sampleSize);
      return {
        label: '红球区 (01–33)',
        color: 'red' as const,
        pad: true,
        stats: computeZoneStats(slice.map((d) => d.redBalls), 1, 33),
        secondary: {
          label: '蓝球区 (01–16)',
          color: 'blue' as const,
          pad: true,
          stats: computeZoneStats(slice.map((d) => [d.blueBall]), 1, 16),
        },
      };
    }
    if (lotteryType === 'dlt') {
      const slice = dltDraws.slice(0, sampleSize);
      return {
        label: '前区 (01–35)',
        color: 'red' as const,
        pad: true,
        stats: computeZoneStats(slice.map((d) => d.frontBalls), 1, 35),
        secondary: {
          label: '后区 (01–12)',
          color: 'blue' as const,
          pad: true,
          stats: computeZoneStats(slice.map((d) => d.backBalls), 1, 12),
        },
      };
    }
    if (lotteryType === 'fc3d' || lotteryType === 'pl3' || lotteryType === 'pl5') {
      const slice = digitDraws.slice(0, sampleSize);
      return {
        label: '各数位综合出现频次 (0–9)',
        color: 'indigo' as const,
        pad: false,
        stats: computeZoneStats(slice.map((d) => d.digits), 0, 9),
        secondary: null,
      };
    }
    const slice = extDraws.slice(0, sampleSize);
    if (lotteryType === 'kl8') {
      return {
        label: '快乐 8 号码 (01–80)',
        color: 'teal' as const,
        pad: true,
        stats: computeZoneStats(slice.map((d) => d.mainNumbers), 1, 80),
        secondary: null,
      };
    }
    if (lotteryType === 'qlc') {
      return {
        label: '七乐彩基本号 (01–30)',
        color: 'red' as const,
        pad: true,
        stats: computeZoneStats(slice.map((d) => d.mainNumbers), 1, 30),
        secondary: null,
      };
    }
    return {
      label: '七星彩前 6 位数字 (0–9)',
      color: 'teal' as const,
      pad: false,
      stats: computeZoneStats(slice.map((d) => d.mainNumbers.slice(0, 6)), 0, 9),
      secondary: {
        label: '第 7 位后区 (0–14)',
        color: 'blue' as const,
        pad: false,
        stats: computeZoneStats(slice.map((d) => [d.mainNumbers[6]]), 0, 14),
      },
    };
  }, [lotteryType, ssqDraws, dltDraws, digitDraws, extDraws, sampleSize]);

  const totalAvailable =
    lotteryType === 'ssq'
      ? ssqDraws.length
      : lotteryType === 'dlt'
        ? dltDraws.length
        : lotteryType === 'fc3d' || lotteryType === 'pl3' || lotteryType === 'pl5'
          ? digitDraws.length
          : extDraws.length;

  if (totalAvailable === 0) return null;

  const fmt = (n: number, pad: boolean) => (pad ? formatBall(n) : String(n));

  return (
    <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('stats')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              subTab === 'stats' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            冷热号与遗漏统计
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              subTab === 'history' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            历期开奖归档（{totalAvailable} 期）
          </button>
        </div>

        {subTab === 'stats' && (
          <div className="inline-flex items-center gap-1 text-xs">
            <span className="text-slate-500">统计样本：</span>
            {([30, 60] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSampleSize(sz)}
                className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                  sampleSize === sz
                    ? 'bg-slate-800 text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                近 {Math.min(sz, totalAvailable)} 期
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="p-5 sm:p-6">
        {subTab === 'stats' ? (
          <div className="space-y-5">
            {[primaryStats, ...(primaryStats.secondary ? [primaryStats.secondary] : [])].map(
              (zone) => (
                <div key={zone.label} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-800">
                      {zone.label}（近 {zone.stats.totalDraws} 期）
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-rose-50/60 border border-rose-100 p-3.5">
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 mb-2">
                        <Flame className="w-3.5 h-3.5" />
                        热号 Top 5（出现最多）
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {zone.stats.hot.map((item) => (
                          <div
                            key={item.num}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs tabular-nums"
                          >
                            <span className="font-bold text-rose-600">{fmt(item.num, zone.pad)}</span>
                            <span className="text-slate-500">{item.count}次</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-sky-50/60 border border-sky-100 p-3.5">
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 mb-2">
                        <Snowflake className="w-3.5 h-3.5" />
                        冷号 Top 5（出现最少 / 遗漏最长）
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {zone.stats.cold.map((item) => (
                          <div
                            key={item.num}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-xs tabular-nums"
                          >
                            <span className="font-bold text-sky-700">{fmt(item.num, zone.pad)}</span>
                            <span className="text-slate-500">
                              {item.count}次 · 遗漏{item.omission}期
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ),
            )}

            <p className="text-[11px] text-slate-400">
              提示：冷热号与遗漏期数仅基于已入库的历史开奖数据统计，每期摇奖均为独立随机事件，历史频率不代表未来开出概率，请理性购彩。
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-96 overflow-y-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5">期号</th>
                  <th className="px-3 py-2.5">开奖日期</th>
                  <th className="px-3 py-2.5">开奖号码</th>
                  <th className="px-3 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {lotteryType === 'ssq' &&
                  ssqDraws.slice(0, 30).map((d) => (
                    <tr key={d.issue} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-800">{d.issue}</td>
                      <td className="px-3 py-2 text-slate-500">{d.drawDate}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {d.redBalls.map((n) => (
                            <Ball key={n} num={n} color="red" size="sm" />
                          ))}
                          <span className="text-slate-300">+</span>
                          <Ball num={d.blueBall} color="blue" size="sm" />
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onJumpToIssue(d.issue)}
                          className="text-xs text-red-600 hover:underline font-medium cursor-pointer"
                        >
                          查此期
                        </button>
                      </td>
                    </tr>
                  ))}

                {lotteryType === 'dlt' &&
                  dltDraws.slice(0, 30).map((d) => (
                    <tr key={d.issue} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-800">{d.issue}</td>
                      <td className="px-3 py-2 text-slate-500">{d.drawDate}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {d.frontBalls.map((n) => (
                            <Ball key={n} num={n} color="red" size="sm" />
                          ))}
                          <span className="text-slate-300">+</span>
                          {d.backBalls.map((n) => (
                            <Ball key={n} num={n} color="blue" size="sm" />
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onJumpToIssue(d.issue)}
                          className="text-xs text-amber-700 hover:underline font-medium cursor-pointer"
                        >
                          查此期
                        </button>
                      </td>
                    </tr>
                  ))}

                {(lotteryType === 'fc3d' || lotteryType === 'pl3' || lotteryType === 'pl5') &&
                  digitDraws.slice(0, 30).map((d) => (
                    <tr key={d.issue} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-800">{d.issue}</td>
                      <td className="px-3 py-2 text-slate-500">{d.drawDate}</td>
                      <td className="px-3 py-2 font-mono font-bold text-indigo-700 tracking-wider">
                        {d.digits.join(' ')}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onJumpToIssue(d.issue)}
                          className="text-xs text-indigo-600 hover:underline font-medium cursor-pointer"
                        >
                          查此期
                        </button>
                      </td>
                    </tr>
                  ))}

                {(lotteryType === 'kl8' || lotteryType === 'qlc' || lotteryType === 'qxc') &&
                  extDraws.slice(0, 30).map((d) => (
                    <tr key={d.issue} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-800">{d.issue}</td>
                      <td className="px-3 py-2 text-slate-500">{d.drawDate}</td>
                      <td className="px-3 py-2 font-mono text-xs text-teal-800">
                        {d.mainNumbers.map((n) => (lotteryType === 'qxc' ? String(n) : formatBall(n))).join(' ')}
                        {d.specialNumber !== undefined ? ` + ${formatBall(d.specialNumber)}` : ''}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onJumpToIssue(d.issue)}
                          className="text-xs text-teal-700 hover:underline font-medium cursor-pointer"
                        >
                          查此期
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
