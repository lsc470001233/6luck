import { Dices, FileText, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  countDigitTicketBets,
  DIGIT_GAME_META,
  parseDigitQuickText,
  validateDigitTicket,
} from '../../shared/digits';
import { BET_UNIT_PRICE } from '../../shared/ssq';
import type { DigitLotteryType, DigitPlayMode, DigitTicketEntry } from '../../shared/types';

interface DigitTicketBuilderProps {
  lotteryType: DigitLotteryType;
  onAddEntries: (entries: DigitTicketEntry[]) => void;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function DigitTicketBuilder({ lotteryType, onAddEntries }: DigitTicketBuilderProps) {
  const meta = DIGIT_GAME_META[lotteryType];
  const [mode, setMode] = useState<DigitPlayMode>('direct');
  const [positions, setPositions] = useState<number[][]>(() =>
    Array.from({ length: meta.length }, () => []),
  );
  const [groupNums, setGroupNums] = useState<number[]>([]);
  const [multiple, setMultiple] = useState<number>(1);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMode('direct');
    setPositions(Array.from({ length: meta.length }, () => []));
    setGroupNums([]);
    setMultiple(1);
    setErrorMsg('');
  }, [lotteryType, meta.length]);

  const togglePositionDigit = (posIdx: number, digit: number) => {
    setErrorMsg('');
    setPositions((prev) =>
      prev.map((arr, idx) => {
        if (idx !== posIdx) return arr;
        return arr.includes(digit)
          ? arr.filter((d) => d !== digit)
          : [...arr, digit].sort((a, b) => a - b);
      }),
    );
  };

  const toggleGroupDigit = (digit: number) => {
    setErrorMsg('');
    setGroupNums((prev) =>
      prev.includes(digit) ? prev.filter((d) => d !== digit) : [...prev, digit].sort((a, b) => a - b),
    );
  };

  const clearSelection = () => {
    setPositions(Array.from({ length: meta.length }, () => []));
    setGroupNums([]);
    setMultiple(1);
    setErrorMsg('');
  };

  const handleRandom = () => {
    setMode('direct');
    setPositions(Array.from({ length: meta.length }, () => [Math.floor(Math.random() * 10)]));
    setErrorMsg('');
  };

  const draftEntry: DigitTicketEntry | null = useMemo(() => {
    if (mode === 'direct') {
      if (positions.length !== meta.length || positions.some((p) => p.length === 0)) return null;
      return { lotteryType, mode: 'direct', positions, multiple };
    }
    const minLen = mode === 'group3' ? 2 : 3;
    if (groupNums.length < minLen) return null;
    return { lotteryType, mode, positions: [groupNums], multiple };
  }, [lotteryType, meta.length, mode, positions, groupNums, multiple]);

  const draftBets = draftEntry ? countDigitTicketBets(draftEntry) : 0;
  const draftCost = draftBets * BET_UNIT_PRICE * multiple;

  const handleAdd = () => {
    if (!draftEntry) {
      setErrorMsg(
        mode === 'direct'
          ? `请为 ${meta.positionLabels.join('、')} 各至少选择 1 个数字`
          : mode === 'group3'
            ? '组选三请至少选择 2 个不重复数字'
            : '组选六请至少选择 3 个不重复数字',
      );
      return;
    }
    const err = validateDigitTicket(draftEntry);
    if (err) {
      setErrorMsg(err);
      return;
    }
    onAddEntries([draftEntry]);
    clearSelection();
  };

  const handlePasteImport = () => {
    const { entries, errors } = parseDigitQuickText(pasteText, lotteryType);
    if (errors.length > 0) setErrorMsg(errors.join('；'));
    else setErrorMsg('');
    if (entries.length > 0) {
      onAddEntries(entries);
      if (errors.length === 0) {
        setPasteText('');
        setShowPaste(false);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('direct');
              setErrorMsg('');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              mode === 'direct'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            直选（单/复式）
          </button>
          {meta.supportsGroup && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('group3');
                  setErrorMsg('');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  mode === 'group3'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                组选三 (346元)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('group6');
                  setErrorMsg('');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  mode === 'group6'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                组选六 (173元)
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRandom}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <Dices className="w-3.5 h-3.5" />
            机选一注
          </button>
          <button
            type="button"
            onClick={() => setShowPaste((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {showPaste ? '收起文本导入' : '快捷文本粘贴'}
          </button>
        </div>
      </div>

      {showPaste && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
          <p className="text-xs text-slate-600">
            每行一注，直接输入数字（{meta.supportsGroup ? '支持前缀“组三/组六”与' : '支持'}倍数，如{' '}
            <code className="px-1 bg-white rounded">
              {meta.length === 5 ? '9 5 7 1 5 x2' : '9 5 7 x2 / 组六 1 5 8'}
            </code>
            ）：
          </p>
          <textarea
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={meta.length === 5 ? '9 5 7 1 5\n01234 x2' : '9 5 7\n组三 5 8 x2\n组六 1 5 8'}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handlePasteImport}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-900 cursor-pointer"
            >
              解析并添加到列表
            </button>
          </div>
        </div>
      )}

      {mode === 'direct' ? (
        <div className="space-y-3">
          {meta.positionLabels.map((label, posIdx) => (
            <div key={label} className="flex flex-wrap items-center gap-2">
              <span className="w-10 text-xs font-semibold text-slate-600 shrink-0">{label}</span>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 flex-1">
                {DIGITS.map((d) => {
                  const selected = positions[posIdx]?.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => togglePositionDigit(posIdx, d)}
                      className={`h-9 rounded-lg text-sm font-semibold tabular-nums transition cursor-pointer ${
                        selected
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-sm font-medium text-slate-700">
            {mode === 'group3' ? '组选三选号（选 2–10 个不同数字）' : '组选六选号（选 3–10 个不同数字）'}
            <span className="ml-2 text-xs text-slate-500">已选 {groupNums.length} 个</span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {DIGITS.map((d) => {
              const selected = groupNums.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleGroupDigit(d)}
                  className={`h-10 rounded-lg text-sm font-semibold tabular-nums transition cursor-pointer ${
                    selected
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  {d}
                </button>
              );
            })}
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
            <strong className="text-indigo-700">¥{draftCost}</strong>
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
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            加入待核对列表
          </button>
        </div>
      </div>
    </div>
  );
}
