import { Trash2, Wallet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clearLedger, loadLedger, removeLedgerEntry, type LedgerEntry } from '../lib/ledger';

interface LedgerModalProps {
  open: boolean;
  onClose: () => void;
}

function formatYuan(v: number): string {
  return `¥${v.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

export function LedgerModal({ open, onClose }: LedgerModalProps) {
  const [items, setItems] = useState<LedgerEntry[]>([]);

  useEffect(() => {
    if (open) setItems(loadLedger());
  }, [open]);

  if (!open) return null;

  const totalCost = items.reduce((s, i) => s + i.cost, 0);
  const totalNet = Math.round(items.reduce((s, i) => s + i.netPrize, 0) * 100) / 100;
  const profit = Math.round((totalNet - totalCost) * 100) / 100;
  const winCount = items.filter((i) => i.netPrize > 0).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-[#E2E6ED] overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E6ED]">
          <div className="flex items-center gap-2 font-bold text-[#111827]">
            <Wallet className="w-5 h-5 text-[#111827]" />
            我的购彩账本（仅存本地浏览器）
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#E2E6ED] bg-[#FAFBFC] divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6ED]">
          <div className="px-4 py-3.5">
            <div className="text-[13px] text-[#4B5563]">累计投入</div>
            <div className="text-[16px] font-bold text-[#111827] mt-0.5 tabular-nums">
              {formatYuan(totalCost)}
            </div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-[13px] text-[#4B5563]">累计实得</div>
            <div className="text-[16px] font-bold text-[#C81E1E] mt-0.5 tabular-nums">
              {formatYuan(totalNet)}
            </div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-[13px] text-[#4B5563]">净盈亏</div>
            <div
              className={`text-[16px] font-bold mt-0.5 tabular-nums ${
                profit >= 0 ? 'text-emerald-700' : 'text-[#4B5563]'
              }`}
            >
              {profit >= 0 ? `+${formatYuan(profit)}` : `-${formatYuan(Math.abs(profit))}`}
            </div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-[13px] text-[#4B5563]">中奖记录</div>
            <div className="text-[16px] font-bold text-[#111827] mt-0.5 tabular-nums">
              {winCount} / {items.length} 次
            </div>
          </div>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-[#E2E6ED]">
          {items.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[#4B5563]">
              暂无账本记录。核对中奖后点击「记入账本」即可在此追踪投入与回报。
            </div>
          ) : (
            items.map((row) => (
              <div
                key={row.id}
                className="px-5 py-3 flex items-center justify-between gap-3 text-[13px] hover:bg-[#FAFBFC]"
              >
                <div>
                  <div className="font-semibold text-[#111827]">
                    {row.lotteryLabel} · {row.issueLabel}
                  </div>
                  <div className="text-[#4B5563]">
                    {new Date(row.createdAt).toLocaleString('zh-CN')} · 投入 {formatYuan(row.cost)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-bold tabular-nums ${
                      row.netPrize > 0 ? 'text-[#C81E1E]' : 'text-[#4B5563]'
                    }`}
                  >
                    实得 {formatYuan(row.netPrize)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setItems(removeLedgerEntry(row.id))}
                    className="p-1 text-slate-400 hover:text-[#C81E1E] cursor-pointer"
                    title="删除记录"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="px-5 py-3 border-t border-[#E2E6ED] bg-[#FAFBFC] flex items-center justify-between text-[13px]">
            <span className="text-[#4B5563]">数据仅存储在当前浏览器，不会上传服务器</span>
            <button
              type="button"
              onClick={() => {
                clearLedger();
                setItems([]);
              }}
              className="text-[#C81E1E] font-medium hover:underline cursor-pointer"
            >
              清空账本
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
