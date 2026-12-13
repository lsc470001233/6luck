import { Award, Info } from 'lucide-react';
import type { MultiIssueCheckSummary } from '../../shared/types';

interface MultiIssueResultPanelProps {
  summary: MultiIssueCheckSummary;
  gameLabel: string;
}

function formatYuan(amount: number): string {
  return `¥${amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

export function MultiIssueResultPanel({ summary, gameLabel }: MultiIssueResultPanelProps) {
  const hasWin = summary.winningIssuesCount > 0;

  return (
    <div className="rounded-2xl bg-white border border-[#E2E6ED] overflow-hidden">
      <div
        className={`p-5 sm:p-6 ${
          hasWin ? 'bg-[#111827] text-white' : 'bg-slate-800 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[14px] font-medium opacity-90">
              {hasWin ? (
                <>
                  <Award className="w-5 h-5 text-amber-400" />
                  {gameLabel}多期追号核对完成（共 {summary.checkedCount} 期，中奖 {summary.winningIssuesCount} 期）
                </>
              ) : (
                <>
                  <Info className="w-5 h-5" />
                  {gameLabel}多期追号核对完成（近 {summary.checkedCount} 期均未中奖）
                </>
              )}
            </div>
            <div className="text-3xl font-bold tabular-nums">
              {formatYuan(summary.totalNet)}
              <span className="ml-2 text-[14px] font-normal opacity-80">累计税后实得</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center bg-white/10 rounded-xl px-4 py-3 text-[13px]">
            <div>
              <div className="opacity-75">累计税前</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatYuan(summary.totalGross)}</div>
            </div>
            <div>
              <div className="opacity-75">累计个税</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatYuan(summary.totalTax)}</div>
            </div>
            <div>
              <div className="opacity-75">累计成本</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatYuan(summary.totalCost)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[13px] text-left">
          <thead className="bg-[#FAFBFC] text-[#4B5563] border-b border-[#E2E6ED]">
            <tr>
              <th className="px-4 py-2.5 font-semibold">期号</th>
              <th className="px-4 py-2.5 font-semibold">开奖日期</th>
              <th className="px-4 py-2.5 font-semibold text-right">本期成本</th>
              <th className="px-4 py-2.5 font-semibold text-right">税前奖金</th>
              <th className="px-4 py-2.5 font-semibold text-right">税后实得</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E6ED] tabular-nums">
            {summary.items.map((item) => (
              <tr key={item.issue} className={item.isWinner ? 'bg-amber-50/40' : ''}>
                <td className="px-4 py-2.5 font-semibold text-[#111827]">第 {item.issue} 期</td>
                <td className="px-4 py-2.5 text-[#4B5563]">{item.drawDate}</td>
                <td className="px-4 py-2.5 text-right text-[#4B5563]">{formatYuan(item.cost)}</td>
                <td className="px-4 py-2.5 text-right">{formatYuan(item.totalGross)}</td>
                <td
                  className={`px-4 py-2.5 text-right font-bold ${
                    item.isWinner ? 'text-[#C81E1E]' : 'text-[#4B5563]'
                  }`}
                >
                  {item.isWinner ? formatYuan(item.totalNet) : '未中奖'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
