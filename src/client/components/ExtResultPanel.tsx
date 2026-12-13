import { AlertTriangle, Award, Info } from 'lucide-react';
import { EXT_GAME_META } from '../../shared/ext-games';
import type { ExtCheckSummary } from '../../shared/types';

interface ExtResultPanelProps {
  summary: ExtCheckSummary;
}

function formatYuan(amount: number): string {
  return `¥${amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

export function ExtResultPanel({ summary }: ExtResultPanelProps) {
  const meta = EXT_GAME_META[summary.draw.lotteryType];

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div
        className={`p-5 sm:p-6 ${
          summary.isWinner
            ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white'
            : 'bg-slate-800 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-sm font-medium opacity-90">
              {summary.isWinner ? (
                <>
                  <Award className="w-5 h-5" />
                  恭喜中奖！（{meta.name}第 {summary.draw.issue} 期）
                </>
              ) : (
                <>
                  <Info className="w-5 h-5" />
                  本期未中奖（{meta.name}第 {summary.draw.issue} 期）
                </>
              )}
            </div>
            <div className="text-3xl sm:text-4xl font-bold tabular-nums">
              {formatYuan(summary.totalNet)}
              <span className="ml-2 text-sm font-normal opacity-85">税后实得</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center bg-black/15 rounded-xl px-4 py-3 text-xs sm:text-sm">
            <div>
              <div className="opacity-75">税前总额</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatYuan(summary.totalGross)}</div>
            </div>
            <div>
              <div className="opacity-75">应扣个税</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatYuan(summary.totalTax)}</div>
            </div>
            <div>
              <div className="opacity-75">投注成本</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatYuan(summary.totalCost)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-4">
        {summary.floatingPrizeMissing && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              您命中了浮动奖级，但当前存储的该期浮动奖金为 0（如 XML 数据源未附带浮动奖金），具体金额请以官方公告为准。
            </span>
          </div>
        )}

        {summary.aggregatedTiers.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs">
                <tr>
                  <th className="px-3 py-2.5">奖级</th>
                  <th className="px-3 py-2.5 text-right">中奖注数</th>
                  <th className="px-3 py-2.5 text-right">单注奖金</th>
                  <th className="px-3 py-2.5 text-right">税前小计</th>
                  <th className="px-3 py-2.5 text-right">个税 (20%)</th>
                  <th className="px-3 py-2.5 text-right">税后实得</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {summary.aggregatedTiers.map((t) => (
                  <tr key={t.key}>
                    <td className="px-3 py-2.5 font-medium text-slate-800">
                      {t.label}
                      {t.isFloating && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-700">
                          浮动
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">{t.totalCount} 注</td>
                    <td className="px-3 py-2.5 text-right">{formatYuan(t.unitPrize)}</td>
                    <td className="px-3 py-2.5 text-right">{formatYuan(t.grossAmount)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-500">
                      {t.taxAmount > 0 ? `-${formatYuan(t.taxAmount)}` : '免税'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-teal-700">
                      {formatYuan(t.netAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
