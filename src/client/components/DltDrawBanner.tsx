import { Calendar, RefreshCw, Sparkles, Trophy } from 'lucide-react';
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
      <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm animate-pulse">
        <div className="h-5 w-44 bg-slate-200 rounded mb-4" />
        <div className="flex gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-10 h-10 rounded-full bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!selectedDraw) {
    return (
      <div className="rounded-2xl bg-white border border-amber-200 p-6 shadow-sm text-center">
        <p className="text-slate-700 font-medium mb-2">暂未获取到超级大乐透开奖数据</p>
        <p className="text-sm text-slate-500 mb-4">
          请点击右上角「设置」登录管理密码，在「开奖数据源与拉取时间」中同步超级大乐透开奖数据。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          前往同步大乐透数据
        </button>
      </div>
    );
  }

  const isBoosted = selectedDraw.poolMoney >= DLT_POOL_BOOST_THRESHOLD;

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold">
            <Trophy className="w-3.5 h-3.5" />
            超级大乐透开奖公告
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5" />
            {selectedDraw.drawDate || '未知日期'}
          </span>
          {isBoosted && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
              <Sparkles className="w-3 h-3" />
              奖池 ≥ 8亿 · 固定奖上浮
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="dlt-issue-select" className="text-xs text-slate-500">
            选择期号：
          </label>
          <select
            id="dlt-issue-select"
            value={selectedDraw.issue}
            onChange={(e) => onSelectIssue(e.target.value)}
            className="text-sm font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            {draws.map((d) => (
              <option key={d.issue} value={d.issue}>
                第 {d.issue} 期 ({d.drawDate})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 mb-5">
        {selectedDraw.frontBalls.map((n) => (
          <Ball key={`f-${n}`} num={n} color="red" size="lg" />
        ))}
        <span className="text-slate-300 font-bold text-lg px-0.5">+</span>
        {selectedDraw.backBalls.map((n) => (
          <Ball key={`b-${n}`} num={n} color="blue" size="lg" />
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-sm">
        <div className="bg-slate-50 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-0.5">一等奖（{selectedDraw.prize1Count} 注）</div>
          <div className="font-semibold text-red-600 tabular-nums">
            {selectedDraw.prize1Amount ? `${selectedDraw.prize1Amount.toLocaleString('zh-CN')} 元` : '—'}
          </div>
          {selectedDraw.prize1AddAmount > 0 && (
            <div className="text-[11px] text-amber-700 mt-0.5 tabular-nums">
              追加 +{selectedDraw.prize1AddAmount.toLocaleString('zh-CN')} 元
            </div>
          )}
        </div>
        <div className="bg-slate-50 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-0.5">二等奖（{selectedDraw.prize2Count} 注）</div>
          <div className="font-semibold text-slate-800 tabular-nums">
            {selectedDraw.prize2Amount ? `${selectedDraw.prize2Amount.toLocaleString('zh-CN')} 元` : '—'}
          </div>
          {selectedDraw.prize2AddAmount > 0 && (
            <div className="text-[11px] text-amber-700 mt-0.5 tabular-nums">
              追加 +{selectedDraw.prize2AddAmount.toLocaleString('zh-CN')} 元
            </div>
          )}
        </div>
        <div className="bg-slate-50 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-0.5">本期销量</div>
          <div className="font-semibold text-slate-700 tabular-nums">{formatMoney(selectedDraw.sales)}</div>
        </div>
        <div className="bg-slate-50 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-0.5">奖池滚存</div>
          <div className="font-semibold text-slate-700 tabular-nums">{formatMoney(selectedDraw.poolMoney)}</div>
        </div>
      </div>
    </div>
  );
}
