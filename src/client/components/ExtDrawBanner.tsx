import { Calendar, RefreshCw, Trophy } from 'lucide-react';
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
      <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm animate-pulse">
        <div className="h-5 w-44 bg-slate-200 rounded mb-4" />
        <div className="flex gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-9 h-9 rounded-full bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!selectedDraw) {
    return (
      <div className="rounded-2xl bg-white border border-amber-200 p-6 shadow-sm text-center">
        <p className="text-slate-700 font-medium mb-2">暂未获取到{meta.name}开奖数据</p>
        <p className="text-sm text-slate-500 mb-4">
          请点击右上角「设置」登录管理密码并同步{meta.name}开奖数据。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          前往同步{meta.shortName}数据
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold">
            <Trophy className="w-3.5 h-3.5" />
            {meta.name}开奖公告（{meta.scheduleNote}）
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5" />
            {selectedDraw.drawDate || '未知日期'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="ext-issue-select" className="text-xs text-slate-500">
            选择期号：
          </label>
          <select
            id="ext-issue-select"
            value={selectedDraw.issue}
            onChange={(e) => onSelectIssue(e.target.value)}
            className="text-sm font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {draws.map((d) => (
              <option key={d.issue} value={d.issue}>
                第 {d.issue} 期 ({d.drawDate})
              </option>
            ))}
          </select>
        </div>
      </div>

      {lotteryType === 'kl8' ? (
        <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
          {selectedDraw.mainNumbers.map((n) => (
            <span
              key={n}
              className="h-8 sm:h-9 rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 text-white font-semibold text-xs sm:text-sm flex items-center justify-center shadow-sm tabular-nums"
            >
              {formatBall(n)}
            </span>
          ))}
        </div>
      ) : lotteryType === 'qlc' ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedDraw.mainNumbers.map((n) => (
            <Ball key={`m-${n}`} num={n} color="red" size="lg" />
          ))}
          {selectedDraw.specialNumber !== undefined && (
            <>
              <span className="text-slate-300 font-bold text-lg px-0.5">+</span>
              <Ball num={selectedDraw.specialNumber} color="blue" size="lg" badge="特" />
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {selectedDraw.mainNumbers.slice(0, 6).map((n, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white font-bold text-base flex items-center justify-center shadow-sm tabular-nums">
                  {n}
                </span>
                <span className="text-[10px] text-slate-400">第{i + 1}位</span>
              </div>
            ))}
            <span className="text-slate-300 font-bold text-lg px-0.5 pb-4">+</span>
            <div className="flex flex-col items-center gap-1">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white font-bold text-base flex items-center justify-center shadow-sm tabular-nums">
                {selectedDraw.mainNumbers[6]}
              </span>
              <span className="text-[10px] text-slate-400">第7位</span>
            </div>
          </div>
          {(selectedDraw.floatingPrizes['1'] || selectedDraw.floatingPrizes['2']) && (
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-sm">
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-xs text-slate-500">一等奖单注</div>
                <div className="font-semibold text-teal-700 tabular-nums">
                  {selectedDraw.floatingPrizes['1']
                    ? `${selectedDraw.floatingPrizes['1'].toLocaleString('zh-CN')} 元`
                    : '—'}
                </div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-xs text-slate-500">二等奖单注</div>
                <div className="font-semibold text-slate-800 tabular-nums">
                  {selectedDraw.floatingPrizes['2']
                    ? `${selectedDraw.floatingPrizes['2'].toLocaleString('zh-CN')} 元`
                    : '—'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
