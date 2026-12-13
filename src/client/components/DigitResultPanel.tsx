import { Award, CheckCircle2, Info } from 'lucide-react';
import { DIGIT_GAME_META, getDigitModeLabel } from '../../shared/digits';
import type { DigitCheckSummary } from '../../shared/types';

interface DigitResultPanelProps {
  summary: DigitCheckSummary;
}

function formatYuan(amount: number): string {
  return `¥${amount.toLocaleString('zh-CN')}`;
}

export function DigitResultPanel({ summary }: DigitResultPanelProps) {
  const meta = DIGIT_GAME_META[summary.draw.lotteryType];

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div
        className={`p-5 sm:p-6 ${
          summary.isWinner
            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'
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

      <div className="p-5 sm:p-6 space-y-3">
        <h4 className="text-sm font-semibold text-slate-800">
          逐组核对明细（共 {summary.entries.length} 组 · {summary.totalBets} 注）
        </h4>
        <div className="space-y-2.5">
          {summary.entries.map((item, idx) => (
            <div
              key={idx}
              className={`rounded-xl border p-3.5 ${
                item.isWinner ? 'border-indigo-200 bg-indigo-50/40' : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700">#{idx + 1}</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                    {getDigitModeLabel(item.entry.mode)}
                  </span>
                  <span className="text-slate-500">
                    {item.bets} 注 × {item.entry.multiple} 倍（¥{item.cost}）
                  </span>
                </div>
                {item.isWinner ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {item.prizeLabel} × {item.winCount} 注 · 税后 {formatYuan(item.netAmount)}
                  </span>
                ) : (
                  <span className="text-slate-400">未中奖</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                {item.entry.mode === 'direct'
                  ? item.entry.positions.map((pos, pIdx) => {
                      const drawDigit = summary.draw.digits[pIdx];
                      const hit = pos.includes(drawDigit);
                      return (
                        <span
                          key={pIdx}
                          className={`px-2 py-1 rounded-lg border ${
                            hit
                              ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                              : 'bg-white text-slate-500 border-slate-200'
                          }`}
                        >
                          {meta.positionLabels[pIdx]}:{pos.join('/')}
                        </span>
                      );
                    })
                  : item.entry.positions[0].map((d) => {
                      const hit = summary.draw.digits.includes(d);
                      return (
                        <span
                          key={d}
                          className={`w-7 h-7 rounded-lg inline-flex items-center justify-center font-bold ${
                            hit
                              ? 'bg-indigo-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-400'
                          }`}
                        >
                          {d}
                        </span>
                      );
                    })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
