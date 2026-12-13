import { RefreshCw } from 'lucide-react';
import { DIGIT_GAME_META } from '../../shared/digits';
import type { DigitDrawRecord, DigitLotteryType } from '../../shared/types';
import { Ball } from './Ball';

interface DigitDrawBannerProps {
  lotteryType: DigitLotteryType;
  draws: DigitDrawRecord[];
  selectedDraw: DigitDrawRecord | null;
  onSelectIssue: (issue: string) => void;
  onOpenSettings: () => void;
  loading: boolean;
}

function formatMoney(val: number): string {
  if (!val) return '—';
  if (val >= 100000000) return `${(val / 100000000).toFixed(2)} 亿`;
  if (val >= 10000) return `${(val / 10000).toFixed(2)} 万`;
  return `${val.toLocaleString('zh-CN')} 元`;
}

export function DigitDrawBanner({
  lotteryType,
  draws,
  selectedDraw,
  onSelectIssue,
  onOpenSettings,
  loading,
}: DigitDrawBannerProps) {
  const meta = DIGIT_GAME_META[lotteryType];

  if (loading && !selectedDraw) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E6ED] p-6 sm:p-8 animate-pulse">
        <div className="h-7 w-56 bg-slate-200 rounded mb-5" />
        <div className="flex gap-3">
          {Array.from({ length: meta.length }).map((_, i) => (
            <div key={i} className="w-11 h-11 rounded-full bg-slate-200" />
          ))}
        </div>
      </section>
    );
  }

  if (!selectedDraw) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E6ED] border-t-[3px] border-t-[#3730A3] p-8 text-center">
        <h1 className="text-xl font-bold text-[#111827] tracking-tight mb-2">{meta.name}开奖公告</h1>
        <p className="text-[15px] text-[#4B5563] mb-5">
          暂未同步到{meta.name}开奖记录，请登录右上角「设置」拉取历史开奖数据。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3730A3] text-white text-[15px] font-semibold hover:bg-[#312E81] motion-snappy cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          前往同步{meta.shortName}数据
        </button>
      </section>
    );
  }

  const sum = selectedDraw.digits.reduce((a, b) => a + b, 0);
  const distinctCount = new Set(selectedDraw.digits).size;
  const shapeNote =
    meta.length === 3
      ? ` · ${distinctCount === 1 ? '豹子' : distinctCount === 2 ? '组三形态' : '组六形态'} · 和值 ${sum}`
      : '';

  return (
    <section className="rounded-2xl bg-white border border-[#E2E6ED] border-t-[3px] border-t-[#3730A3] overflow-hidden">
      <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#111827] tracking-[-0.025em]">
              {meta.name} · 第 {selectedDraw.issue} 期
            </h1>
            <span className="text-[13px] text-[#4B5563]">
              每日开奖 · {selectedDraw.drawDate || '—'}
              {shapeNote}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            {selectedDraw.digits.map((d, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1.5">
                <Ball num={d} color="indigo" size="lg" unpadded />
                <span className="text-[13px] text-[#4B5563]">{meta.positionLabels[idx]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 lg:self-start">
          <label htmlFor="digit-issue-select" className="text-[13px] font-medium text-[#4B5563] shrink-0">
            切换期号
          </label>
          <select
            id="digit-issue-select"
            value={selectedDraw.issue}
            onChange={(e) => onSelectIssue(e.target.value)}
            className="text-[14px] font-medium bg-[#F6F7F9] border border-[#D4DAE3] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3730A3]/30 focus:border-[#3730A3]"
          >
            {draws.map((d) => (
              <option key={d.issue} value={d.issue}>
                第 {d.issue} 期（{d.drawDate}）
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 border-t border-[#E2E6ED] bg-[#FAFBFC] divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6ED]">
        <div className="px-5 py-3.5">
          <div className="text-[13px] text-[#4B5563]">直选固定奖</div>
          <div className="text-[15px] font-bold text-[#3730A3] mt-0.5 tabular-nums">
            {meta.length === 5 ? '100,000 元' : '1,040 元'}
          </div>
        </div>
        {meta.supportsGroup && (
          <div className="px-5 py-3.5">
            <div className="text-[13px] text-[#4B5563]">组选三 / 组选六</div>
            <div className="text-[15px] font-semibold text-[#111827] mt-0.5 tabular-nums">
              346 元 / 173 元
            </div>
          </div>
        )}
        <div className="px-5 py-3.5">
          <div className="text-[13px] text-[#4B5563]">本期销量</div>
          <div className="text-[15px] font-semibold text-[#111827] mt-0.5 tabular-nums">
            {formatMoney(selectedDraw.sales)}
          </div>
        </div>
      </div>
    </section>
  );
}
