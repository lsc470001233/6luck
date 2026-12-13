import { AlertTriangle, Award, CheckCircle2, Info } from 'lucide-react';
import type { DltCheckSummary } from '../../shared/types';
import { Ball } from './Ball';

interface DltResultPanelProps {
  summary: DltCheckSummary;
}

function formatYuan(amount: number): string {
  return `¥${amount.toLocaleString('zh-CN')}`;
}

export function DltResultPanel({ summary }: DltResultPanelProps) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div
        className={`p-5 sm:p-6 ${
          summary.isWinner
            ? 'bg-gradient-to-r from-amber-600 to-orange-500 text-white'
            : 'bg-slate-800 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-sm font-medium opacity-90">
              {summary.isWinner ? (
                <>
                  <Award className="w-5 h-5" />
                  恭喜中奖！（大乐透第 {summary.draw.issue} 期）
                </>
              ) : (
                <>
                  <Info className="w-5 h-5" />
                  本期未中奖（大乐透第 {summary.draw.issue} 期）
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

      <div className="p-5 sm:p-6 space-y-5">
        {summary.floatingPrizeMissing && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              您命中了一等奖或二等奖，但当前存储的该期浮动奖金为 0，请以中国体育彩票官方公告为准。
            </span>
          </div>
        )}

        {summary.aggregatedTiers.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-slate-800 mb-2.5">中奖奖级汇总（七奖级新规）</h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs">
                  <tr>
                    <th className="px-3 py-2.5">奖级</th>
                    <th className="px-3 py-2.5 text-right">中奖注数</th>
                    <th className="px-3 py-2.5 text-right">单注基本</th>
                    <th className="px-3 py-2.5 text-right">单注追加</th>
                    <th className="px-3 py-2.5 text-right">税前小计</th>
                    <th className="px-3 py-2.5 text-right">个税 (20%)</th>
                    <th className="px-3 py-2.5 text-right">税后实得</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {summary.aggregatedTiers.map((tier) => (
                    <tr key={tier.level}>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        {tier.label}
                        {tier.isFloating && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                            浮动
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">{tier.totalCount} 注</td>
                      <td className="px-3 py-2.5 text-right">{formatYuan(tier.unitBasePrize)}</td>
                      <td className="px-3 py-2.5 text-right text-amber-700">
                        {tier.unitAddPrize > 0 ? `+${formatYuan(tier.unitAddPrize)}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right">{formatYuan(tier.grossAmount)}</td>
                      <td className="px-3 py-2.5 text-right text-slate-500">
                        {tier.taxAmount > 0 ? `-${formatYuan(tier.taxAmount)}` : '免税'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-amber-700">
                        {formatYuan(tier.netAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              注：追加投注仅参与一、二等奖浮动奖分配（多得 80%）；单注合计中奖金额超过 10,000 元按 20% 扣缴偶然所得税。
            </p>
          </div>
        )}

        <div>
          <h4 className="text-sm font-semibold text-slate-800 mb-2.5">
            逐组核对明细（共 {summary.entries.length} 组 · {summary.totalBets} 注）
          </h4>
          <div className="space-y-2.5">
            {summary.entries.map((item, idx) => {
              const hitFrontSet = new Set(item.hitFronts);
              const hitBackSet = new Set(item.hitBacks);
              const e = item.entry;
              const typeLabel =
                e.type === 'single' ? '单式' : e.type === 'multiple' ? '复式' : '胆拖';

              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-3.5 ${
                    item.isWinner ? 'border-amber-200 bg-amber-50/30' : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-700">#{idx + 1}</span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {typeLabel}
                      </span>
                      {e.additional && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                          追加
                        </span>
                      )}
                      <span className="text-slate-500">
                        {item.bets} 注 × {e.multiple} 倍（¥{item.cost}）
                      </span>
                    </div>
                    {item.isWinner ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        税后 {formatYuan(item.totalNet)}
                      </span>
                    ) : (
                      <span className="text-slate-400">未中奖</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {e.type === 'dantuo' ? (
                      <>
                        {e.frontDan.map((n) => (
                          <Ball
                            key={`fd-${n}`}
                            num={n}
                            color="red"
                            size="sm"
                            badge="胆"
                            hit={hitFrontSet.has(n)}
                            dimmed={!hitFrontSet.has(n)}
                          />
                        ))}
                        <span className="text-xs text-slate-400">|</span>
                        {e.frontTuo.map((n) => (
                          <Ball
                            key={`ft-${n}`}
                            num={n}
                            color="red"
                            size="sm"
                            hit={hitFrontSet.has(n)}
                            dimmed={!hitFrontSet.has(n)}
                          />
                        ))}
                      </>
                    ) : (
                      e.fronts.map((n) => (
                        <Ball
                          key={`f-${n}`}
                          num={n}
                          color="red"
                          size="sm"
                          hit={hitFrontSet.has(n)}
                          dimmed={!hitFrontSet.has(n)}
                        />
                      ))
                    )}

                    <span className="text-slate-300 font-bold px-0.5">+</span>

                    {e.type === 'dantuo' ? (
                      <>
                        {e.backDan.map((n) => (
                          <Ball
                            key={`bd-${n}`}
                            num={n}
                            color="blue"
                            size="sm"
                            badge="胆"
                            hit={hitBackSet.has(n)}
                            dimmed={!hitBackSet.has(n)}
                          />
                        ))}
                        {e.backDan.length > 0 && <span className="text-xs text-slate-400">|</span>}
                        {e.backTuo.map((n) => (
                          <Ball
                            key={`bt-${n}`}
                            num={n}
                            color="blue"
                            size="sm"
                            hit={hitBackSet.has(n)}
                            dimmed={!hitBackSet.has(n)}
                          />
                        ))}
                      </>
                    ) : (
                      e.backs.map((n) => (
                        <Ball
                          key={`b-${n}`}
                          num={n}
                          color="blue"
                          size="sm"
                          hit={hitBackSet.has(n)}
                          dimmed={!hitBackSet.has(n)}
                        />
                      ))
                    )}
                  </div>

                  {item.tiers.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      {item.tiers.map((t) => (
                        <span
                          key={t.level}
                          className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium"
                        >
                          {t.label} × {t.totalCount} 注
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
