import { Calendar, RefreshCw, Trophy } from 'lucide-react';
import { DIGIT_GAME_META } from '../../shared/digits';
import type { DigitDrawRecord, DigitLotteryType } from '../../shared/types';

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
      <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm animate-pulse">
        <div className="h-5 w-44 bg-slate-200 rounded mb-4" />
        <div className="flex gap-2">
          {Array.from({ length: meta.length }).map((_, i) => (
            <div key={i} className="w-11 h-11 rounded-xl bg-slate-200" />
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
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          前往同步{meta.shortName}数据
        </button>
      </div>
    );
  }

  const sum = selectedDraw.digits.reduce((a, b) => a + b, 0);
  const distinctCount = new Set(selectedDraw.digits).size;
  const shapeLabel =
    meta.length === 3
      ? distinctCount === 1
        ? '豹子'
        : distinctCount === 2
          ? '组三形态'
          : '组六形态'
      : '';

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
            <Trophy className="w-3.5 h-3.5" />
            {meta.name}开奖公告（每日开奖）
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5" />
            {selectedDraw.drawDate || '未知日期'}
          </span>
          {shapeLabel && (
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
              {shapeLabel} · 和值 {sum}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="digit-issue-select" className="text-xs text-slate-500">
            选择期号：
          </label>
          <select
            id="digit-issue-select"
            value={selectedDraw.issue}
            onChange={(e) => onSelectIssue(e.target.value)}
            className="text-sm font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {draws.map((d) => (
              <option key={d.issue} value={d.issue}>
                第 {d.issue} 期 ({d.drawDate})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-5">
        {selectedDraw.digits.map((d, idx) => (
          <div key={idx} className="flex flex-col items-center gap-1">
            <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-bold text-lg flex items-center justify-center shadow-sm tabular-nums">
              {d}
            </span>
            <span className="text-[10px] text-slate-400">{meta.positionLabels[idx]}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 text-sm">
        <div className="bg-slate-50 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-0.5">直选固定奖</div>
          <div className="font-semibold text-indigo-700 tabular-nums">
            {meta.length === 5 ? '100,000 元' : '1,040 元'}
          </div>
        </div>
        {meta.supportsGroup && (
          <div className="bg-slate-50 rounded-xl p-3">
            <div className="text-xs text-slate-500 mb-0.5">组三 / 组六固定奖</div>
            <div className="font-semibold text-slate-800 tabular-nums">346 元 / 173 元</div>
          </div>
        )}
        <div className="bg-slate-50 rounded-xl p-3">
          <div className="text-xs text-slate-500 mb-0.5">本期销量</div>
          <div className="font-semibold text-slate-700 tabular-nums">{formatMoney(selectedDraw.sales)}</div>
        </div>
      </div>
    </div>
  );
}
