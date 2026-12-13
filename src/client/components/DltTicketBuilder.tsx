import { Dices, FileText, Plus, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  countDltTicketBets,
  DLT_ADD_PRICE,
  DLT_BASE_PRICE,
  parseDltQuickText,
  validateDltTicket,
} from '../../shared/dlt';
import { formatBall } from '../../shared/ssq';
import type { DltTicketEntry, TicketType } from '../../shared/types';

interface DltTicketBuilderProps {
  onAddEntries: (entries: DltTicketEntry[]) => void;
}

const FRONT_NUMBERS = Array.from({ length: 35 }, (_, i) => i + 1);
const BACK_NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1);

export function DltTicketBuilder({ onAddEntries }: DltTicketBuilderProps) {
  const [playType, setPlayType] = useState<TicketType>('single');
  const [fronts, setFronts] = useState<number[]>([]);
  const [backs, setBacks] = useState<number[]>([]);
  const [frontDan, setFrontDan] = useState<number[]>([]);
  const [frontTuo, setFrontTuo] = useState<number[]>([]);
  const [backDan, setBackDan] = useState<number[]>([]);
  const [backTuo, setBackTuo] = useState<number[]>([]);
  const [frontDantuoMode, setFrontDantuoMode] = useState<'dan' | 'tuo'>('dan');
  const [backDantuoMode, setBackDantuoMode] = useState<'dan' | 'tuo'>('tuo');
  const [multiple, setMultiple] = useState<number>(1);
  const [additional, setAdditional] = useState<boolean>(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handlePlayTypeChange = (next: TicketType) => {
    setPlayType(next);
    setErrorMsg('');
    if (next === 'single') {
      setFronts((prev) => prev.slice(0, 5));
      setBacks((prev) => prev.slice(0, 2));
    }
  };

  const toggleFront = (n: number) => {
    setErrorMsg('');
    if (playType === 'dantuo') {
      if (frontDantuoMode === 'dan') {
        if (frontDan.includes(n)) {
          setFrontDan(frontDan.filter((x) => x !== n));
        } else {
          if (frontDan.length >= 4) {
            setErrorMsg('大乐透前区胆码最多选择 4 个');
            return;
          }
          setFrontTuo((prev) => prev.filter((x) => x !== n));
          setFrontDan([...frontDan, n].sort((a, b) => a - b));
        }
      } else {
        if (frontTuo.includes(n)) {
          setFrontTuo(frontTuo.filter((x) => x !== n));
        } else {
          if (frontDan.length + frontTuo.length >= 18) {
            setErrorMsg('前区胆码与拖码总数不能超过 18 个');
            return;
          }
          setFrontDan((prev) => prev.filter((x) => x !== n));
          setFrontTuo([...frontTuo, n].sort((a, b) => a - b));
        }
      }
      return;
    }

    if (fronts.includes(n)) {
      setFronts(fronts.filter((x) => x !== n));
    } else {
      const maxFront = playType === 'single' ? 5 : 18;
      if (fronts.length >= maxFront) {
        setErrorMsg(playType === 'single' ? '单式前区最多选 5 个（多选请切到复式）' : '复式前区最多选 18 个');
        return;
      }
      setFronts([...fronts, n].sort((a, b) => a - b));
    }
  };

  const toggleBack = (n: number) => {
    setErrorMsg('');
    if (playType === 'dantuo') {
      if (backDantuoMode === 'dan') {
        if (backDan.includes(n)) {
          setBackDan([]);
        } else {
          setBackTuo((prev) => prev.filter((x) => x !== n));
          setBackDan([n]);
        }
      } else {
        if (backTuo.includes(n)) {
          setBackTuo(backTuo.filter((x) => x !== n));
        } else {
          setBackDan((prev) => prev.filter((x) => x !== n));
          setBackTuo([...backTuo, n].sort((a, b) => a - b));
        }
      }
      return;
    }

    if (backs.includes(n)) {
      setBacks(backs.filter((x) => x !== n));
    } else {
      const maxBack = playType === 'single' ? 2 : 12;
      if (backs.length >= maxBack) {
        setErrorMsg(playType === 'single' ? '单式后区最多选 2 个（多选请切到复式）' : '后区最多选 12 个');
        return;
      }
      setBacks([...backs, n].sort((a, b) => a - b));
    }
  };

  const clearSelection = () => {
    setFronts([]);
    setBacks([]);
    setFrontDan([]);
    setFrontTuo([]);
    setBackDan([]);
    setBackTuo([]);
    setMultiple(1);
    setErrorMsg('');
  };

  const handleRandomSingle = () => {
    const fPool = [...FRONT_NUMBERS];
    const pickedFronts: number[] = [];
    for (let i = 0; i < 5; i++) {
      pickedFronts.push(fPool.splice(Math.floor(Math.random() * fPool.length), 1)[0]);
    }
    const bPool = [...BACK_NUMBERS];
    const pickedBacks: number[] = [];
    for (let i = 0; i < 2; i++) {
      pickedBacks.push(bPool.splice(Math.floor(Math.random() * bPool.length), 1)[0]);
    }
    setPlayType('single');
    setFronts(pickedFronts.sort((a, b) => a - b));
    setBacks(pickedBacks.sort((a, b) => a - b));
    setErrorMsg('');
  };

  const draftEntry: DltTicketEntry | null = useMemo(() => {
    if (playType === 'single') {
      if (fronts.length !== 5 || backs.length !== 2) return null;
      return { type: 'single', fronts, backs, multiple, additional };
    }
    if (playType === 'multiple') {
      if (fronts.length < 5 || backs.length < 2) return null;
      return { type: 'multiple', fronts, backs, multiple, additional };
    }
    if (
      frontDan.length < 1 ||
      frontTuo.length < 2 ||
      frontDan.length + frontTuo.length < 6 ||
      backDan.length + backTuo.length < 2
    ) {
      return null;
    }
    return { type: 'dantuo', frontDan, frontTuo, backDan, backTuo, multiple, additional };
  }, [playType, fronts, backs, frontDan, frontTuo, backDan, backTuo, multiple, additional]);

  const draftBets = draftEntry ? countDltTicketBets(draftEntry) : 0;
  const unitPrice = additional ? DLT_ADD_PRICE : DLT_BASE_PRICE;
  const draftCost = draftBets * unitPrice * multiple;

  const handleAdd = () => {
    if (!draftEntry) {
      setErrorMsg(
        playType === 'single'
          ? '请选择 5 个前区号码和 2 个后区号码'
          : playType === 'multiple'
            ? '请至少选择 5 个前区号码和 2 个后区号码'
            : '请选择 1–4 个前区胆码、2 个以上前区拖码（合计≥6）及至少 2 个后区号码',
      );
      return;
    }
    const err = validateDltTicket(draftEntry);
    if (err) {
      setErrorMsg(err);
      return;
    }
    onAddEntries([draftEntry]);
    clearSelection();
  };

  const handlePasteImport = () => {
    const { entries, errors } = parseDltQuickText(pasteText);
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
                  ? 'bg-white text-amber-700 shadow-sm'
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
            每行一注，前后区用 <code className="px-1 bg-white rounded">+</code> 或{' '}
            <code className="px-1 bg-white rounded">|</code> 分隔，可写“追加”和倍数（如{' '}
            <code className="px-1 bg-white rounded">01 08 15 23 31 + 03 09 追加 x2</code>）：
          </p>
          <textarea
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'01 08 15 23 31 + 03 09\n13 23 28 31 35 + 03 09 追加 x2'}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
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

      {/* 前区 01-35 */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium text-slate-700">
            前区号码（01–35）
            {playType === 'single' && (
              <span className="ml-2 text-xs text-slate-500">已选 {fronts.length}/5</span>
            )}
            {playType === 'multiple' && (
              <span className="ml-2 text-xs text-slate-500">已选 {fronts.length} 个（5–18个）</span>
            )}
            {playType === 'dantuo' && (
              <span className="ml-2 text-xs text-slate-500">
                前胆 {frontDan.length}/4 · 前拖 {frontTuo.length}
              </span>
            )}
          </div>

          {playType === 'dantuo' && (
            <div className="inline-flex rounded-lg bg-amber-50 p-0.5 border border-amber-200 text-xs">
              <button
                type="button"
                onClick={() => setFrontDantuoMode('dan')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  frontDantuoMode === 'dan' ? 'bg-amber-500 text-white' : 'text-amber-800'
                }`}
              >
                选前胆（1–4）
              </button>
              <button
                type="button"
                onClick={() => setFrontDantuoMode('tuo')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  frontDantuoMode === 'tuo' ? 'bg-red-600 text-white' : 'text-red-700'
                }`}
              >
                选前拖
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-12 gap-1.5">
          {FRONT_NUMBERS.map((n) => {
            const isDan = playType === 'dantuo' && frontDan.includes(n);
            const isSelected =
              playType === 'dantuo' ? isDan || frontTuo.includes(n) : fronts.includes(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleFront(n)}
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

      {/* 后区 01-12 */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium text-slate-700">
            后区号码（01–12）
            {playType === 'single' && (
              <span className="ml-2 text-xs text-slate-500">已选 {backs.length}/2</span>
            )}
            {playType === 'multiple' && (
              <span className="ml-2 text-xs text-slate-500">已选 {backs.length} 个（2–12个）</span>
            )}
            {playType === 'dantuo' && (
              <span className="ml-2 text-xs text-slate-500">
                后胆 {backDan.length}/1 · 后拖 {backTuo.length}
              </span>
            )}
          </div>

          {playType === 'dantuo' && (
            <div className="inline-flex rounded-lg bg-sky-50 p-0.5 border border-sky-200 text-xs">
              <button
                type="button"
                onClick={() => setBackDantuoMode('dan')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  backDantuoMode === 'dan' ? 'bg-amber-500 text-white' : 'text-sky-800'
                }`}
              >
                选后胆（0–1）
              </button>
              <button
                type="button"
                onClick={() => setBackDantuoMode('tuo')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  backDantuoMode === 'tuo' ? 'bg-blue-600 text-white' : 'text-blue-700'
                }`}
              >
                选后拖
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
          {BACK_NUMBERS.map((n) => {
            const isDan = playType === 'dantuo' && backDan.includes(n);
            const isSelected =
              playType === 'dantuo' ? isDan || backTuo.includes(n) : backs.includes(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleBack(n)}
                className={`relative h-9 rounded-full text-sm font-semibold tabular-nums transition cursor-pointer ${
                  isDan
                    ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-300'
                    : isSelected
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                {formatBall(n)}
                {isDan && (
                  <span className="absolute -top-1 -right-1 text-[9px] px-1 rounded-full bg-blue-700 text-white">
                    胆
                  </span>
                )}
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

      {/* 倍数、追加与添加操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={additional}
              onChange={(e) => setAdditional(e.target.checked)}
              className="w-3.5 h-3.5 accent-amber-600"
            />
            追加投注（¥3/注）
          </label>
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
            <strong className="text-amber-700">¥{draftCost}</strong>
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
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            加入待核对列表
          </button>
        </div>
      </div>
    </div>
  );
}
