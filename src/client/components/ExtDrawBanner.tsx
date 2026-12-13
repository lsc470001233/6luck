import { RefreshCw } from 'lucide-react';
import { EXT_GAME_META } from '../../shared/ext-games';
import { formatBall } from '../../shared/ssq';
import type { ExtDrawRecord, ExtLotteryType } from '../../shared/types';
import { Ball } from './Ball';

interface ExtDrawBannerProps {
  lotteryType: ExtLotteryType;
  draws: ExtDrawRecord[];
  selectedDraw: ExtDrawRecord | null;
  onSelectIssue: (issue: string) => void;
  onOpenSettings: () => void;
  loading: boolean;
}

export function ExtDrawBanner({
  lotteryType,
  draws,
  selectedDraw,
  onSelectIssue,
  onOpenSettings,
  loading,
}: ExtDrawBannerProps) {
  const meta = EXT_GAME_META[lotteryType];

  if (loading && !selectedDraw) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E6ED] p-6 sm:p-8 animate-pulse">
        <div className="h-7 w-56 bg-slate-200 rounded mb-5" />
        <div className="flex gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-10 h-10 rounded-full bg-slate-200" />
          ))}
        </div>
      </section>
    );
  }

  if (!selectedDraw) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E6ED] border-t-[3px] border-t-[#0F766E] p-8 text-center">
        <h1 className="text-xl font-bold text-[#111827] tracking-tight mb-2">{meta.name}开奖公告</h1>
        <p className="text-[15px] text-[#4B5563] mb-5">
          暂未同步到{meta.name}开奖记录，请登录右上角「设置」拉取历史开奖数据。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-[15px] font-semibold hover:bg-[#115E59] motion-snappy cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          前往同步{meta.shortName}数据
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-white border border-[#E2E6ED] border-t-[3px] border-t-[#0F766E] overflow-hidden">
      <div className="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
        <div className="space-y-4 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#111827] tracking-[-0.025em]">
              {meta.name} · 第 {selectedDraw.issue} 期
            </h1>
            <span className="text-[13px] text-[#4B5563]">
              {meta.scheduleNote} · 开奖日期 {selectedDraw.drawDate || '—'}
            </span>
          </div>

          {lotteryType === 'kl8' ? (
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 max-w-2xl">
              {selectedDraw.mainNumbers.map((n) => (
                <span
                  key={n}
                  className="h-9 rounded-xl lottery-sphere-teal text-white font-bold text-[14px] flex items-center justify-center tabular-nums"
                >
                  {formatBall(n)}
                </span>
              ))}
            </div>
          ) : lotteryType === 'qlc' ? (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {selectedDraw.mainNumbers.map((n) => (
                <Ball key={`m-${n}`} num={n} color="red" size="lg" />
              ))}
              {selectedDraw.specialNumber !== undefined && (
                <>
                  <span className="text-slate-300 font-light text-2xl px-1 select-none">+</span>
                  <Ball num={selectedDraw.specialNumber} color="blue" size="lg" badge="特" />
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {selectedDraw.mainNumbers.slice(0, 6).map((n, i) => (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <Ball num={n} color="teal" size="lg" unpadded />
                  <span className="text-[13px] text-[#4B5563]">第{i + 1}位</span>
                </div>
              ))}
              <span className="text-slate-300 font-light text-2xl px-1 pb-6 select-none">+</span>
              <div className="flex flex-col items-center gap-1.5">
                <Ball num={selectedDraw.mainNumbers[6]} color="blue" size="lg" unpadded />
                <span className="text-[13px] text-[#4B5563]">第7位</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <label htmlFor="ext-issue-select" className="text-[13px] font-medium text-[#4B5563] shrink-0">
            切换期号
          </label>
          <select
            id="ext-issue-select"
            value={selectedDraw.issue}
            onChange={(e) => onSelectIssue(e.target.value)}
            className="text-[14px] font-medium bg-[#F6F7F9] border border-[#D4DAE3] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          >
            {draws.map((d) => (
              <option key={d.issue} value={d.issue}>
                第 {d.issue} 期（{d.drawDate}）
              </option>
            ))}
          </select>
        </div>
      </div>

      {lotteryType === 'qxc' && (selectedDraw.floatingPrizes['1'] || selectedDraw.floatingPrizes['2']) && (
        <div className="grid grid-cols-2 border-t border-[#E2E6ED] bg-[#FAFBFC] divide-x divide-[#E2E6ED]">
          <div className="px-5 py-3.5">
            <div className="text-[13px] text-[#4B5563]">一等奖单注</div>
            <div className="text-[15px] font-bold text-[#0F766E] mt-0.5 tabular-nums">
              {selectedDraw.floatingPrizes['1']
                ? `${selectedDraw.floatingPrizes['1'].toLocaleString('zh-CN')} 元`
                : '—'}
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[13px] text-[#4B5563]">二等奖单注</div>
            <div className="text-[15px] font-bold text-[#111827] mt-0.5 tabular-nums">
              {selectedDraw.floatingPrizes['2']
                ? `${selectedDraw.floatingPrizes['2'].toLocaleString('zh-CN')} 元`
                : '—'}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
