import { Dices, FileText, Plus, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  BET_UNIT_PRICE,
  countTicketBets,
  formatBall,
  parseQuickText,
  validateTicket,
} from '../../shared/ssq';
import type { TicketEntry, TicketType } from '../../shared/types';

interface TicketBuilderProps {
  onAddEntries: (entries: TicketEntry[]) => void;
}

const RED_NUMBERS = Array.from({ length: 33 }, (_, i) => i + 1);
const BLUE_NUMBERS = Array.from({ length: 16 }, (_, i) => i + 1);

export function TicketBuilder({ onAddEntries }: TicketBuilderProps) {
  const [playType, setPlayType] = useState<TicketType>('single');
  const [reds, setReds] = useState<number[]>([]);
  const [redDan, setRedDan] = useState<number[]>([]);
  const [redTuo, setRedTuo] = useState<number[]>([]);
  const [dantuoMode, setDantuoMode] = useState<'dan' | 'tuo'>('dan');
  const [blues, setBlues] = useState<number[]>([]);
  const [multiple, setMultiple] = useState<number>(1);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handlePlayTypeChange = (next: TicketType) => {
    setPlayType(next);
    setErrorMsg('');
    if (next === 'single') {
      setReds((prev) => prev.slice(0, 6));
      setBlues((prev) => prev.slice(0, 1));
    }
  };

  const toggleRed = (n: number) => {
    setErrorMsg('');
    if (playType === 'dantuo') {
      if (dantuoMode === 'dan') {
        if (redDan.includes(n)) {
          setRedDan(redDan.filter((x) => x !== n));
        } else {
          if (redDan.length >= 5) {
            setErrorMsg('红球胆码最多选择 5 个');
            return;
          }
          setRedTuo((prev) => prev.filter((x) => x !== n));
          setRedDan([...redDan, n].sort((a, b) => a - b));
        }
      } else {
        if (redTuo.includes(n)) {
          setRedTuo(redTuo.filter((x) => x !== n));
        } else {
          if (redDan.length + redTuo.length >= 20) {
            setErrorMsg('红球胆码与拖码总数不能超过 20 个');
            return;
          }
          setRedDan((prev) => prev.filter((x) => x !== n));
          setRedTuo([...redTuo, n].sort((a, b) => a - b));
        }
      }
      return;
    }

    if (reds.includes(n)) {
      setReds(reds.filter((x) => x !== n));
    } else {
      const maxRed = playType === 'single' ? 6 : 20;
      if (reds.length >= maxRed) {
        setErrorMsg(playType === 'single' ? '单式玩法最多选 6 个红球（如需多选请切到复式）' : '复式红球最多选 20 个');
        return;
      }
      setReds([...reds, n].sort((a, b) => a - b));
    }
  };

  const toggleBlue = (n: number) => {
    setErrorMsg('');
    if (blues.includes(n)) {
      setBlues(blues.filter((x) => x !== n));
    } else {
      if (playType === 'single') {
        setBlues([n]);
      } else {
        setBlues([...blues, n].sort((a, b) => a - b));
      }
    }
  };

  const clearSelection = () => {
    setReds([]);
    setRedDan([]);
    setRedTuo([]);
    setBlues([]);
    setMultiple(1);
    setErrorMsg('');
  };

  const handleRandomSingle = () => {
    const pool = [...RED_NUMBERS];
    const pickedReds: number[] = [];
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      pickedReds.push(pool.splice(idx, 1)[0]);
    }
    const pickedBlue = Math.floor(Math.random() * 16) + 1;
    setPlayType('single');
    setReds(pickedReds.sort((a, b) => a - b));
    setBlues([pickedBlue]);
    setErrorMsg('');
  };

  const draftEntry: TicketEntry | null = useMemo(() => {
    if (playType === 'single') {
      if (reds.length !== 6 || blues.length !== 1) return null;
      return { type: 'single', reds, blue: blues[0], multiple };
    }
    if (playType === 'multiple') {
      if (reds.length < 6 || blues.length < 1) return null;
      return { type: 'multiple', reds, blues, multiple };
    }
    if (redDan.length < 1 || redTuo.length < 2 || redDan.length + redTuo.length < 7 || blues.length < 1) {
      return null;
    }
    return { type: 'dantuo', redDan, redTuo, blues, multiple };
  }, [playType, reds, redDan, redTuo, blues, multiple]);

  const draftBets = draftEntry ? countTicketBets(draftEntry) : 0;
  const draftCost = draftBets * BET_UNIT_PRICE * multiple;

  const handleAdd = () => {
    if (!draftEntry) {
      setErrorMsg(
        playType === 'single'
          ? '请选择 6 个红球和 1 个蓝球'
          : playType === 'multiple'
            ? '请至少选择 6 个红球和 1 个蓝球'
            : '请至少选择 1–5 个红胆、2 个以上红拖（合计 >= 7 个）和 1 个蓝球',
      );
      return;
    }
    const err = validateTicket(draftEntry);
    if (err) {
      setErrorMsg(err);
      return;
    }
    onAddEntries([draftEntry]);
    clearSelection();
  };

  const handlePasteImport = () => {
    const { entries, errors } = parseQuickText(pasteText);
    if (errors.length > 0) {
      setErrorMsg(errors.join('；'));
    } else {
      setErrorMsg('');
    }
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
          {(
            [
              ['single', '单式'],
              ['multiple', '复式'],
              ['dantuo', '胆拖'],
            ] as [TicketType, string][]
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => handlePlayTypeChange(type)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                playType === type
                  ? 'bg-white text-red-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRandomSingle}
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
            每行一注，红蓝球用 <code className="px-1 bg-white rounded">+</code> 或{' '}
            <code className="px-1 bg-white rounded">|</code> 分隔，末尾可加倍数（如{' '}
            <code className="px-1 bg-white rounded">01 05 12 18 25 31 + 08 x2</code>）：
          </p>
          <textarea
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'01 05 12 18 25 31 + 08\n02 06 11 19 24 30 33 + 04 12 x2'}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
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

      {/* 红球区 */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium text-slate-700">
            红球区（01–33）
            {playType === 'single' && (
              <span className="ml-2 text-xs text-slate-500">已选 {reds.length}/6</span>
            )}
            {playType === 'multiple' && (
              <span className="ml-2 text-xs text-slate-500">已选 {reds.length} 个（6–20个）</span>
            )}
            {playType === 'dantuo' && (
              <span className="ml-2 text-xs text-slate-500">
                胆码 {redDan.length}/5 · 拖码 {redTuo.length}
              </span>
            )}
          </div>

          {playType === 'dantuo' && (
            <div className="inline-flex rounded-lg bg-amber-50 p-0.5 border border-amber-200 text-xs">
              <button
                type="button"
                onClick={() => setDantuoMode('dan')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  dantuoMode === 'dan' ? 'bg-amber-500 text-white' : 'text-amber-800'
                }`}
              >
                选红胆（1–5）
              </button>
              <button
                type="button"
                onClick={() => setDantuoMode('tuo')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  dantuoMode === 'tuo' ? 'bg-red-600 text-white' : 'text-red-700'
                }`}
              >
                选红拖
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-11 gap-1.5">
          {RED_NUMBERS.map((n) => {
            const isDan = playType === 'dantuo' && redDan.includes(n);
            const isSelected =
              playType === 'dantuo' ? isDan || redTuo.includes(n) : reds.includes(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleRed(n)}
                className={`relative h-9 rounded-full text-sm font-semibold tabular-nums transition cursor-pointer ${
                  isDan
                    ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-300'
                    : isSelected
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-600'
                }`}
              >
                {formatBall(n)}
                {isDan && (
                  <span className="absolute -top-1 -right-1 text-[9px] px-1 rounded-full bg-red-700 text-white">
                    胆
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 蓝球区 */}
      <div className="space-y-2">
        <div className="text-sm font-medium text-slate-700">
          蓝球区（01–16）
          <span className="ml-2 text-xs text-slate-500">
            {playType === 'single' ? `已选 ${blues.length}/1` : `已选 ${blues.length} 个`}
          </span>
        </div>
        <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5">
          {BLUE_NUMBERS.map((n) => {
            const isSelected = blues.includes(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleBlue(n)}
                className={`h-9 rounded-full text-sm font-semibold tabular-nums transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                {formatBall(n)}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      {/* 倍数与添加操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5 text-slate-600">
            倍数
            <input
              type="number"
              min={1}
              max={99}
              value={multiple}
              onChange={(e) => {
                const v = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                setMultiple(v);
              }}
              className="w-16 text-center rounded-lg border border-slate-300 py-1 text-sm font-semibold text-slate-800"
            />
            倍
          </label>
          <span className="text-xs text-slate-500">
            共 <strong className="text-slate-800">{draftBets * multiple}</strong> 注 ·{' '}
            <strong className="text-red-600">¥{draftCost}</strong>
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
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            加入待核对列表
          </button>
        </div>
      </div>
    </div>
  );
}
