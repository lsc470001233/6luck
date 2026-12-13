import { RefreshCw } from 'lucide-react';
import { DLT_POOL_BOOST_THRESHOLD } from '../../shared/dlt';
import type { DltDrawRecord } from '../../shared/types';
import { Ball } from './Ball';

interface DltDrawBannerProps {
  draws: DltDrawRecord[];
  selectedDraw: DltDrawRecord | null;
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

export function DltDrawBanner({
  draws,
  selectedDraw,
  onSelectIssue,
  onOpenSettings,
  loading,
}: DltDrawBannerProps) {
  if (loading && !selectedDraw) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E6ED] p-6 sm:p-8 animate-pulse">
        <div className="h-7 w-56 bg-slate-200 rounded mb-5" />
        <div className="flex gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-11 h-11 rounded-full bg-slate-200" />
          ))}
        </div>
      </section>
    );
  }

  if (!selectedDraw) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E6ED] border-t-[3px] border-t-[#B45309] p-8 text-center">
        <h1 className="text-xl font-bold text-[#111827] tracking-tight mb-2">超级大乐透开奖公告</h1>
        <p className="text-[15px] text-[#4B5563] mb-5">
          暂未同步到大乐透开奖记录，请登录右上角「设置」拉取历史开奖数据。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B45309] text-white text-[15px] font-semibold hover:bg-[#92400E] motion-snappy cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          前往同步大乐透数据
        </button>
      </section>
    );
  }

  const isBoosted = selectedDraw.poolMoney >= DLT_POOL_BOOST_THRESHOLD;

  return (
    <section className="rounded-2xl bg-white border border-[#E2E6ED] border-t-[3px] border-t-[#B45309] overflow-hidden">
      <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#111827] tracking-[-0.025em]">
              超级大乐透 · 第 {selectedDraw.issue} 期
            </h1>
            <span className="text-[13px] text-[#4B5563]">
              开奖日期 {selectedDraw.drawDate || '—'}
              {isBoosted ? ' · 奖池满 8 亿，三至七等奖固定奖已上浮' : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {selectedDraw.frontBalls.map((n) => (
              <Ball key={`f-${n}`} num={n} color="amber" size="lg" />
            ))}
            <span className="text-slate-300 font-light text-2xl px-1 select-none">+</span>
            {selectedDraw.backBalls.map((n) => (
              <Ball key={`b-${n}`} num={n} color="blue" size="lg" />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 lg:self-start">
          <label htmlFor="dlt-issue-select" className="text-[13px] font-medium text-[#4B5563] shrink-0">
            切换期号
          </label>
          <select
            id="dlt-issue-select"
            value={selectedDraw.issue}
            onChange={(e) => onSelectIssue(e.target.value)}
            className="text-[14px] font-medium bg-[#F6F7F9] border border-[#D4DAE3] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
          >
            {draws.map((d) => (
              <option key={d.issue} value={d.issue}>
                第 {d.issue} 期（{d.drawDate}）
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#E2E6ED] bg-[#FAFBFC] divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6ED]">
        <div className="px-5 py-3.5">
          <div className="text-[13px] text-[#4B5563]">一等奖（{selectedDraw.prize1Count} 注）</div>
          <div className="text-[15px] font-bold text-[#B45309] mt-0.5 tabular-nums">
            {selectedDraw.prize1Amount ? `${selectedDraw.prize1Amount.toLocaleString('zh-CN')} 元` : '—'}
          </div>
          {selectedDraw.prize1AddAmount > 0 && (
            <div className="text-[13px] text-[#4B5563] tabular-nums">
              追加 +{selectedDraw.prize1AddAmount.toLocaleString('zh-CN')} 元
            </div>
          )}
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[13px] text-[#4B5563]">二等奖（{selectedDraw.prize2Count} 注）</div>
          <div className="text-[15px] font-bold text-[#111827] mt-0.5 tabular-nums">
            {selectedDraw.prize2Amount ? `${selectedDraw.prize2Amount.toLocaleString('zh-CN')} 元` : '—'}
          </div>
          {selectedDraw.prize2AddAmount > 0 && (
            <div className="text-[13px] text-[#4B5563] tabular-nums">
              追加 +{selectedDraw.prize2AddAmount.toLocaleString('zh-CN')} 元
            </div>
          )}
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[13px] text-[#4B5563]">本期销量</div>
          <div className="text-[15px] font-semibold text-[#111827] mt-0.5 tabular-nums">
            {formatMoney(selectedDraw.sales)}
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[13px] text-[#4B5563]">奖池滚存</div>
          <div className="text-[15px] font-semibold text-[#111827] mt-0.5 tabular-nums">
            {formatMoney(selectedDraw.poolMoney)}
          </div>
        </div>
      </div>
    </section>
  );
}
