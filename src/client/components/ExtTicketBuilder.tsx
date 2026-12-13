import { Dices, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { countExtTicketBets, validateExtTicket } from '../../shared/ext-games';
import { BET_UNIT_PRICE, formatBall } from '../../shared/ssq';
import type { ExtLotteryType, ExtTicketEntry } from '../../shared/types';

interface ExtTicketBuilderProps {
  lotteryType: ExtLotteryType;
  onAddEntries: (entries: ExtTicketEntry[]) => void;
}

const KL8_NUMS = Array.from({ length: 80 }, (_, i) => i + 1);
const QLC_NUMS = Array.from({ length: 30 }, (_, i) => i + 1);
const QXC_FRONT = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const QXC_BACK = Array.from({ length: 15 }, (_, i) => i);

export function ExtTicketBuilder({ lotteryType, onAddEntries }: ExtTicketBuilderProps) {
  const [kl8Pick, setKl8Pick] = useState(5);
  const [selectedNums, setSelectedNums] = useState<number[]>([]);
  const [qxcPositions, setQxcPositions] = useState<number[][]>(() =>
    Array.from({ length: 7 }, () => []),
  );
  const [multiple, setMultiple] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setSelectedNums([]);
    setQxcPositions(Array.from({ length: 7 }, () => []));
    setMultiple(1);
    setErrorMsg('');
  }, [lotteryType]);

  const toggleNum = (n: number, maxCount: number) => {
    setErrorMsg('');
    setSelectedNums((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= maxCount) {
        setErrorMsg(`最多选择 ${maxCount} 个号码`);
        return prev;
      }
      return [...prev, n].sort((a, b) => a - b);
    });
  };

  const toggleQxcPos = (posIdx: number, digit: number) => {
    setErrorMsg('');
    setQxcPositions((prev) =>
      prev.map((arr, i) => {
        if (i !== posIdx) return arr;
        return arr.includes(digit)
          ? arr.filter((d) => d !== digit)
          : [...arr, digit].sort((a, b) => a - b);
      }),
    );
  };

  const clearSelection = () => {
    setSelectedNums([]);
    setQxcPositions(Array.from({ length: 7 }, () => []));
    setMultiple(1);
    setErrorMsg('');
  };

  const handleRandom = () => {
    setErrorMsg('');
    if (lotteryType === 'kl8') {
      const pool = [...KL8_NUMS];
      const out: number[] = [];
      for (let i = 0; i < kl8Pick; i++) {
        out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      setSelectedNums(out.sort((a, b) => a - b));
    } else if (lotteryType === 'qlc') {
      const pool = [...QLC_NUMS];
      const out: number[] = [];
      for (let i = 0; i < 7; i++) {
        out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      setSelectedNums(out.sort((a, b) => a - b));
    } else {
      setQxcPositions([
        ...Array.from({ length: 6 }, () => [Math.floor(Math.random() * 10)]),
        [Math.floor(Math.random() * 15)],
      ]);
    }
  };

  const draftEntry: ExtTicketEntry | null = useMemo(() => {
    if (lotteryType === 'kl8') {
      if (selectedNums.length < kl8Pick) return null;
      return { lotteryType: 'kl8', pick: kl8Pick, numbers: selectedNums, multiple };
    }
    if (lotteryType === 'qlc') {
      if (selectedNums.length < 7) return null;
      return { lotteryType: 'qlc', numbers: selectedNums, multiple };
    }
    if (qxcPositions.some((p) => p.length === 0)) return null;
    return { lotteryType: 'qxc', positions: qxcPositions, multiple };
  }, [lotteryType, kl8Pick, selectedNums, qxcPositions, multiple]);

  const draftBets = draftEntry ? countExtTicketBets(draftEntry) : 0;
  const draftCost = draftBets * BET_UNIT_PRICE * multiple;

  const handleAdd = () => {
    if (!draftEntry) {
      setErrorMsg(
        lotteryType === 'kl8'
          ? `选${kl8Pick}玩法请至少选择 ${kl8Pick} 个号码`
          : lotteryType === 'qlc'
            ? '七乐彩请至少选择 7 个号码'
            : '请为七星彩 7 个数位各至少选择 1 个数字',
      );
      return;
    }
    const err = validateExtTicket(draftEntry);
    if (err) {
      setErrorMsg(err);
      return;
    }
    onAddEntries([draftEntry]);
    clearSelection();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {lotteryType === 'kl8' ? (
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setKl8Pick(p);
                  setErrorMsg('');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  kl8Pick === p ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                选{p}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-500">
            {lotteryType === 'qlc'
              ? '七乐彩：从 01–30 选 7–15 个号码（支持复式）'
              : '七星彩：前 6 位 0–9，第 7 位 0–14（支持按位复式）'}
          </span>
        )}

        <button
          type="button"
          onClick={handleRandom}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <Dices className="w-3.5 h-3.5" />
          机选一注
        </button>
      </div>

      {lotteryType === 'kl8' ? (
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            已选 <strong className="text-slate-800">{selectedNums.length}</strong> 个（选{kl8Pick}需选 {kl8Pick}–20 个，支持复式）
          </div>
          <div className="grid grid-cols-8 sm:grid-cols-10 gap-1.5">
            {KL8_NUMS.map((n) => {
              const active = selectedNums.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleNum(n, 20)}
                  className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
                  }`}
                >
                  {formatBall(n)}
                </button>
              );
            })}
          </div>
        </div>
      ) : lotteryType === 'qlc' ? (
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            已选 <strong className="text-slate-800">{selectedNums.length}</strong> 个（7–15 个）
          </div>
          <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
            {QLC_NUMS.map((n) => {
              const active = selectedNums.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleNum(n, 15)}
                  className={`h-9 rounded-full text-sm font-semibold tabular-nums transition cursor-pointer ${
                    active
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  {formatBall(n)}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {Array.from({ length: 6 }, (_, posIdx) => (
            <div key={posIdx} className="flex flex-wrap items-center gap-2">
              <span className="w-12 text-xs font-semibold text-slate-600 shrink-0">
                第 {posIdx + 1} 位
              </span>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 flex-1">
                {QXC_FRONT.map((d) => {
                  const active = qxcPositions[posIdx]?.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleQxcPos(posIdx, d)}
                      className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer ${
                        active
                          ? 'bg-teal-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="w-12 text-xs font-semibold text-blue-700 shrink-0">第 7 位</span>
            <div className="grid grid-cols-5 sm:grid-cols-15 gap-1.5 flex-1">
              {QXC_BACK.map((d) => {
                const active = qxcPositions[6]?.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleQxcPos(6, d)}
                    className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-600'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5 text-slate-600">
            倍数
            <input
              type="number"
              min={1}
              max={99}
              value={multiple}
              onChange={(e) => setMultiple(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
              className="w-16 text-center rounded-lg border border-slate-300 py-1 text-sm font-semibold text-slate-800"
            />
            倍
          </label>
          <span className="text-xs text-slate-500">
            共 <strong className="text-slate-800">{draftBets * multiple}</strong> 注 ·{' '}
            <strong className="text-teal-700">¥{draftCost}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearSelection}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            清空
          </button>
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            加入待核对列表
          </button>
        </div>
      </div>
    </div>
  );
}
