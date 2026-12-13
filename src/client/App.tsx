import {
  Calculator,
  Camera,
  Check,
  Grid2x2,
  Loader2,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { countDigitTicketBets, DIGIT_GAME_META, getDigitModeLabel } from '../shared/digits';
import { countDltTicketBets, DLT_ADD_PRICE, DLT_BASE_PRICE } from '../shared/dlt';
import { countExtTicketBets, EXT_GAME_META } from '../shared/ext-games';
import { BET_UNIT_PRICE, countTicketBets, formatBall } from '../shared/ssq';
import type {
  CheckSummary,
  DigitCheckSummary,
  DigitDrawRecord,
  DigitLotteryType,
  DigitOcrResult,
  DigitTicketEntry,
  DltCheckSummary,
  DltDrawRecord,
  DltOcrResult,
  DltTicketEntry,
  DrawRecord,
  ExtCheckSummary,
  ExtDrawRecord,
  ExtLotteryType,
  ExtTicketEntry,
  LotteryType,
  OcrResult,
  TicketEntry,
} from '../shared/types';
import {
  checkDigitTickets,
  checkDltTickets,
  checkExtTickets,
  checkTickets,
  fetchDigitDraws,
  fetchDltDraws,
  fetchDraws,
  fetchExtDraws,
  fetchLatestDigitDraw,
  fetchLatestDltDraw,
  fetchLatestDraw,
  fetchLatestExtDraw,
  getAuthStatus,
} from './api';
import { AdSlot } from './components/AdSlot';
import { Ball } from './components/Ball';
import { DigitDrawBanner } from './components/DigitDrawBanner';
import { DigitResultPanel } from './components/DigitResultPanel';
import { DigitTicketBuilder } from './components/DigitTicketBuilder';
import { DltDrawBanner } from './components/DltDrawBanner';
import { DltResultPanel } from './components/DltResultPanel';
import { DltTicketBuilder } from './components/DltTicketBuilder';
import { DrawBanner } from './components/DrawBanner';
import { ExtDrawBanner } from './components/ExtDrawBanner';
import { ExtResultPanel } from './components/ExtResultPanel';
import { ExtTicketBuilder } from './components/ExtTicketBuilder';
import { GuideSection } from './components/GuideSection';
import { LegalModal, type LegalDocType } from './components/LegalModal';
import { OcrUploader } from './components/OcrUploader';
import { ResultPanel } from './components/ResultPanel';
import { SettingsModal } from './components/SettingsModal';
import { StatsAndHistoryPanel } from './components/StatsAndHistoryPanel';
import { TicketBuilder } from './components/TicketBuilder';

const LOTTERY_TABS: Array<{ id: LotteryType; label: string; activeClass: string }> = [
  { id: 'ssq', label: '双色球', activeClass: 'bg-white text-red-600 shadow-sm' },
  { id: 'dlt', label: '大乐透', activeClass: 'bg-white text-amber-700 shadow-sm' },
  { id: 'fc3d', label: '福彩3D', activeClass: 'bg-white text-indigo-700 shadow-sm' },
  { id: 'pl3', label: '排列3', activeClass: 'bg-white text-indigo-700 shadow-sm' },
  { id: 'pl5', label: '排列5', activeClass: 'bg-white text-indigo-700 shadow-sm' },
  { id: 'kl8', label: '快乐8', activeClass: 'bg-white text-teal-700 shadow-sm' },
  { id: 'qlc', label: '七乐彩', activeClass: 'bg-white text-teal-700 shadow-sm' },
  { id: 'qxc', label: '七星彩', activeClass: 'bg-white text-teal-700 shadow-sm' },
];

function isDigitGame(t: LotteryType): t is DigitLotteryType {
  return t === 'fc3d' || t === 'pl3' || t === 'pl5';
}

function isExtGame(t: LotteryType): t is ExtLotteryType {
  return t === 'kl8' || t === 'qlc' || t === 'qxc';
}

export default function App() {
  const [lotteryType, setLotteryType] = useState<LotteryType>('ssq');

  // 双色球状态
  const [ssqDraws, setSsqDraws] = useState<DrawRecord[]>([]);
  const [selectedSsqIssue, setSelectedSsqIssue] = useState<string>('');
  const [loadingSsq, setLoadingSsq] = useState(true);
  const [ssqEntries, setSsqEntries] = useState<TicketEntry[]>([]);
  const [ssqSummary, setSsqSummary] = useState<CheckSummary | null>(null);

  // 大乐透状态
  const [dltDraws, setDltDraws] = useState<DltDrawRecord[]>([]);
  const [selectedDltIssue, setSelectedDltIssue] = useState<string>('');
  const [loadingDlt, setLoadingDlt] = useState(false);
  const [dltLoadedOnce, setDltLoadedOnce] = useState(false);
  const [dltEntries, setDltEntries] = useState<DltTicketEntry[]>([]);
  const [dltSummary, setDltSummary] = useState<DltCheckSummary | null>(null);

  // 每日数字彩状态（按彩种分桶）
  const [digitDrawsMap, setDigitDrawsMap] = useState<Record<DigitLotteryType, DigitDrawRecord[]>>({
    fc3d: [],
    pl3: [],
    pl5: [],
  });
  const [digitIssueMap, setDigitIssueMap] = useState<Record<DigitLotteryType, string>>({
    fc3d: '',
    pl3: '',
    pl5: '',
  });
  const [digitLoadedMap, setDigitLoadedMap] = useState<Record<DigitLotteryType, boolean>>({
    fc3d: false,
    pl3: false,
    pl5: false,
  });
  const [loadingDigit, setLoadingDigit] = useState(false);
  const [digitEntriesMap, setDigitEntriesMap] = useState<Record<DigitLotteryType, DigitTicketEntry[]>>({
    fc3d: [],
    pl3: [],
    pl5: [],
  });
  const [digitSummaryMap, setDigitSummaryMap] = useState<
    Record<DigitLotteryType, DigitCheckSummary | null>
  >({
    fc3d: null,
    pl3: null,
    pl5: null,
  });

  // 扩展数字彩状态（快乐8 / 七乐彩 / 七星彩）
  const [extDrawsMap, setExtDrawsMap] = useState<Record<ExtLotteryType, ExtDrawRecord[]>>({
    kl8: [],
    qlc: [],
    qxc: [],
  });
  const [extIssueMap, setExtIssueMap] = useState<Record<ExtLotteryType, string>>({
    kl8: '',
    qlc: '',
    qxc: '',
  });
  const [extLoadedMap, setExtLoadedMap] = useState<Record<ExtLotteryType, boolean>>({
    kl8: false,
    qlc: false,
    qxc: false,
  });
  const [loadingExt, setLoadingExt] = useState(false);
  const [extEntriesMap, setExtEntriesMap] = useState<Record<ExtLotteryType, ExtTicketEntry[]>>({
    kl8: [],
    qlc: [],
    qxc: [],
  });
  const [extSummaryMap, setExtSummaryMap] = useState<Record<ExtLotteryType, ExtCheckSummary | null>>({
    kl8: null,
    qlc: null,
    qxc: null,
  });

  // 鉴权与通用状态
  const [adminConfigured, setAdminConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [activeTab, setActiveTab] = useState<'manual' | 'ocr'>('manual');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');

  const loadSsqDraws = useCallback(async () => {
    setLoadingSsq(true);
    try {
      let { draws: list } = await fetchDraws(60, 0);
      if (list.length === 0) {
        const latestRes = await fetchLatestDraw();
        if (latestRes.draw) {
          const refreshed = await fetchDraws(60, 0);
          list = refreshed.draws.length > 0 ? refreshed.draws : [latestRes.draw];
        }
      }
      setSsqDraws(list);
      setSelectedSsqIssue((prev) =>
        prev && list.some((d) => d.issue === prev) ? prev : (list[0]?.issue ?? ''),
      );
    } catch {
      // ignore
    } finally {
      setLoadingSsq(false);
    }
  }, []);

  const loadDltDraws = useCallback(async () => {
    setLoadingDlt(true);
    try {
      let { draws: list } = await fetchDltDraws(60, 0);
      if (list.length === 0) {
        const latestRes = await fetchLatestDltDraw();
        if (latestRes.draw) {
          const refreshed = await fetchDltDraws(60, 0);
          list = refreshed.draws.length > 0 ? refreshed.draws : [latestRes.draw];
        }
      }
      setDltDraws(list);
      setSelectedDltIssue((prev) =>
        prev && list.some((d) => d.issue === prev) ? prev : (list[0]?.issue ?? ''),
      );
      setDltLoadedOnce(true);
    } catch {
      setDltLoadedOnce(true);
    } finally {
      setLoadingDlt(false);
    }
  }, []);

  const loadDigitDraws = useCallback(async (game: DigitLotteryType) => {
    setLoadingDigit(true);
    try {
      let { draws: list } = await fetchDigitDraws(game, 60, 0);
      if (list.length === 0) {
        const latestRes = await fetchLatestDigitDraw(game);
        if (latestRes.draw) {
          const refreshed = await fetchDigitDraws(game, 60, 0);
          list = refreshed.draws.length > 0 ? refreshed.draws : [latestRes.draw];
        }
      }
      setDigitDrawsMap((prev) => ({ ...prev, [game]: list }));
      setDigitIssueMap((prev) => ({
        ...prev,
        [game]: prev[game] && list.some((d) => d.issue === prev[game]) ? prev[game] : (list[0]?.issue ?? ''),
      }));
      setDigitLoadedMap((prev) => ({ ...prev, [game]: true }));
    } catch {
      setDigitLoadedMap((prev) => ({ ...prev, [game]: true }));
    } finally {
      setLoadingDigit(false);
    }
  }, []);

  const loadExtDraws = useCallback(async (game: ExtLotteryType) => {
    setLoadingExt(true);
    try {
      let { draws: list } = await fetchExtDraws(game, 60, 0);
      if (list.length === 0) {
        const latestRes = await fetchLatestExtDraw(game);
        if (latestRes.draw) {
          const refreshed = await fetchExtDraws(game, 60, 0);
          list = refreshed.draws.length > 0 ? refreshed.draws : [latestRes.draw];
        }
      }
      setExtDrawsMap((prev) => ({ ...prev, [game]: list }));
      setExtIssueMap((prev) => ({
        ...prev,
        [game]: prev[game] && list.some((d) => d.issue === prev[game]) ? prev[game] : (list[0]?.issue ?? ''),
      }));
      setExtLoadedMap((prev) => ({ ...prev, [game]: true }));
    } catch {
      setExtLoadedMap((prev) => ({ ...prev, [game]: true }));
    } finally {
      setLoadingExt(false);
    }
  }, []);

  useEffect(() => {
    loadSsqDraws();
    getAuthStatus()
      .then((res) => {
        setAdminConfigured(res.configured);
        setAuthenticated(res.authenticated);
      })
      .catch(() => {});
  }, [loadSsqDraws]);

  useEffect(() => {
    if (lotteryType === 'dlt' && !dltLoadedOnce) {
      loadDltDraws();
    } else if (isDigitGame(lotteryType) && !digitLoadedMap[lotteryType]) {
      loadDigitDraws(lotteryType);
    } else if (isExtGame(lotteryType) && !extLoadedMap[lotteryType]) {
      loadExtDraws(lotteryType);
    }
  }, [lotteryType, dltLoadedOnce, digitLoadedMap, extLoadedMap, loadDltDraws, loadDigitDraws, loadExtDraws]);

  const isDlt = lotteryType === 'dlt';
  const isDigit = isDigitGame(lotteryType);
  const isExt = isExtGame(lotteryType);

  const selectedSsqDraw = ssqDraws.find((d) => d.issue === selectedSsqIssue) ?? ssqDraws[0] ?? null;
  const selectedDltDraw = dltDraws.find((d) => d.issue === selectedDltIssue) ?? dltDraws[0] ?? null;
  const currentDigitDraws = isDigit ? digitDrawsMap[lotteryType] : [];
  const selectedDigitDraw = isDigit
    ? (currentDigitDraws.find((d) => d.issue === digitIssueMap[lotteryType]) ?? currentDigitDraws[0] ?? null)
    : null;
  const currentDigitEntries = isDigit ? digitEntriesMap[lotteryType] : [];
  const currentDigitSummary = isDigit ? digitSummaryMap[lotteryType] : null;

  const currentExtDraws = isExt ? extDrawsMap[lotteryType] : [];
  const selectedExtDraw = isExt
    ? (currentExtDraws.find((d) => d.issue === extIssueMap[lotteryType]) ?? currentExtDraws[0] ?? null)
    : null;
  const currentExtEntries = isExt ? extEntriesMap[lotteryType] : [];
  const currentExtSummary = isExt ? extSummaryMap[lotteryType] : null;

  const handleSsqOcr = (result: OcrResult) => {
    if (result.issue && ssqDraws.some((d) => d.issue === result.issue)) {
      setSelectedSsqIssue(result.issue);
    }
    if (result.entries.length > 0) {
      setSsqEntries((prev) => [...prev, ...result.entries]);
      setSsqSummary(null);
      setCheckError('');
    }
  };

  const handleDltOcr = (result: DltOcrResult) => {
    if (result.issue && dltDraws.some((d) => d.issue === result.issue)) {
      setSelectedDltIssue(result.issue);
    }
    if (result.entries.length > 0) {
      setDltEntries((prev) => [...prev, ...result.entries]);
      setDltSummary(null);
      setCheckError('');
    }
  };

  const handleDigitOcr = (result: DigitOcrResult) => {
    if (!isDigit) return;
    if (result.issue && currentDigitDraws.some((d) => d.issue === result.issue)) {
      setDigitIssueMap((prev) => ({ ...prev, [lotteryType]: result.issue! }));
    }
    if (result.entries.length > 0) {
      setDigitEntriesMap((prev) => ({
        ...prev,
        [lotteryType]: [...prev[lotteryType], ...result.entries],
      }));
      setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
      setCheckError('');
    }
  };

  const handleCheck = async () => {
    setCheckError('');
    setChecking(true);
    try {
      if (isExt) {
        if (currentExtEntries.length === 0) {
          setCheckError(`请先添加至少一组${EXT_GAME_META[lotteryType].name}号码`);
          return;
        }
        const res = await checkExtTickets(lotteryType, selectedExtDraw?.issue, currentExtEntries);
        setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: res }));
      } else if (isDigit) {
        if (currentDigitEntries.length === 0) {
          setCheckError(`请先添加至少一组${DIGIT_GAME_META[lotteryType].name}号码`);
          return;
        }
        const res = await checkDigitTickets(lotteryType, selectedDigitDraw?.issue, currentDigitEntries);
        setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: res }));
      } else if (isDlt) {
        if (dltEntries.length === 0) {
          setCheckError('请先添加至少一组大乐透号码或拍照识别');
          return;
        }
        const res = await checkDltTickets(selectedDltDraw?.issue, dltEntries);
        setDltSummary(res);
      } else {
        if (ssqEntries.length === 0) {
          setCheckError('请先添加至少一组双色球号码或拍照识别');
          return;
        }
        const res = await checkTickets(selectedSsqDraw?.issue, ssqEntries);
        setSsqSummary(res);
      }
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : '核对失败');
    } finally {
      setChecking(false);
    }
  };

  const currentGameLabel = isExt
    ? EXT_GAME_META[lotteryType].name
    : isDigit
      ? DIGIT_GAME_META[lotteryType].name
      : isDlt
        ? '超级大乐透'
        : '双色球';
  const currentIssue = isExt
    ? selectedExtDraw?.issue
    : isDigit
      ? selectedDigitDraw?.issue
      : isDlt
        ? selectedDltDraw?.issue
        : selectedSsqDraw?.issue;
  const currentCount = isExt
    ? currentExtEntries.length
    : isDigit
      ? currentDigitEntries.length
      : isDlt
        ? dltEntries.length
        : ssqEntries.length;

  const totalPendingBets = isExt
    ? currentExtEntries.reduce((sum, e) => sum + countExtTicketBets(e) * e.multiple, 0)
    : isDigit
      ? currentDigitEntries.reduce((sum, e) => sum + countDigitTicketBets(e) * e.multiple, 0)
      : isDlt
        ? dltEntries.reduce((sum, e) => sum + countDltTicketBets(e) * e.multiple, 0)
        : ssqEntries.reduce((sum, e) => sum + countTicketBets(e) * e.multiple, 0);

  const totalPendingCost = isDlt
    ? dltEntries.reduce(
        (sum, e) =>
          sum + countDltTicketBets(e) * (e.additional ? DLT_ADD_PRICE : DLT_BASE_PRICE) * e.multiple,
        0,
      )
    : totalPendingBets * BET_UNIT_PRICE;

  const accentBtn = isExt
    ? 'bg-teal-600 hover:bg-teal-700'
    : isDigit
      ? 'bg-indigo-600 hover:bg-indigo-700'
      : isDlt
        ? 'bg-amber-600 hover:bg-amber-700'
        : 'bg-red-600 hover:bg-red-700';

  const accentBorderTab = isExt
    ? 'border-teal-600 text-teal-700 bg-white'
    : isDigit
      ? 'border-indigo-600 text-indigo-700 bg-white'
      : isDlt
        ? 'border-amber-600 text-amber-700 bg-white'
        : 'border-red-600 text-red-600 bg-white';

  return (
    <div className="min-h-screen flex flex-col">
      {/* 顶栏 */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-8 h-8 rounded-xl text-white font-bold flex items-center justify-center shadow-sm text-sm ${
                isDigit
                  ? 'bg-gradient-to-br from-indigo-500 to-violet-600'
                  : isDlt
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                    : 'bg-gradient-to-br from-red-500 to-rose-600'
              }`}
            >
              6L
            </span>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight text-base">6luck 彩票查奖</h1>
              <p className="text-[11px] text-slate-500 leading-tight">
                福彩 · 体彩全玩法智能查奖
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              authenticated
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {authenticated ? <ShieldCheck className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
            {authenticated ? '已登录设置' : '设置'}
          </button>
        </div>

        {/* 彩种导航条 */}
        <div className="max-w-4xl mx-auto px-4 pb-2.5 overflow-x-auto">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold gap-0.5">
            {LOTTERY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setLotteryType(tab.id);
                  setCheckError('');
                }}
                className={`px-3.5 py-1.5 rounded-lg whitespace-nowrap transition cursor-pointer ${
                  lotteryType === tab.id ? tab.activeClass : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* 主体 */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-6">
        {isExt ? (
          <ExtDrawBanner
            lotteryType={lotteryType}
            draws={currentExtDraws}
            selectedDraw={selectedExtDraw}
            onSelectIssue={(issue) => {
              setExtIssueMap((prev) => ({ ...prev, [lotteryType]: issue }));
              setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            loading={loadingExt}
          />
        ) : isDigit ? (
          <DigitDrawBanner
            lotteryType={lotteryType}
            draws={currentDigitDraws}
            selectedDraw={selectedDigitDraw}
            onSelectIssue={(issue) => {
              setDigitIssueMap((prev) => ({ ...prev, [lotteryType]: issue }));
              setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            loading={loadingDigit}
          />
        ) : isDlt ? (
          <DltDrawBanner
            draws={dltDraws}
            selectedDraw={selectedDltDraw}
            onSelectIssue={(issue) => {
              setSelectedDltIssue(issue);
              setDltSummary(null);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            loading={loadingDlt}
          />
        ) : (
          <DrawBanner
            draws={ssqDraws}
            selectedDraw={selectedSsqDraw}
            onSelectIssue={(issue) => {
              setSelectedSsqIssue(issue);
              setSsqSummary(null);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            loading={loadingSsq}
          />
        )}

        {/* 录入工作台 */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50/60">
            <button
              type="button"
              onClick={() => setActiveTab('manual')}
              className={`flex-1 py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition cursor-pointer ${
                activeTab === 'manual' ? accentBorderTab : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
              手动选号 / 粘贴
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ocr')}
              className={`flex-1 py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition cursor-pointer ${
                activeTab === 'ocr' ? accentBorderTab : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Camera className="w-4 h-4" />
              拍照 / 传图识别
            </button>
          </div>

          <div className="p-5 sm:p-6">
            {isExt ? (
              <ExtTicketBuilder
                lotteryType={lotteryType}
                onAddEntries={(newList) => {
                  setExtEntriesMap((prev) => ({
                    ...prev,
                    [lotteryType]: [...prev[lotteryType], ...newList],
                  }));
                  setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                  setCheckError('');
                }}
              />
            ) : activeTab === 'manual' ? (
              isDigit ? (
                <DigitTicketBuilder
                  lotteryType={lotteryType}
                  onAddEntries={(newList) => {
                    setDigitEntriesMap((prev) => ({
                      ...prev,
                      [lotteryType]: [...prev[lotteryType], ...newList],
                    }));
                    setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                    setCheckError('');
                  }}
                />
              ) : isDlt ? (
                <DltTicketBuilder
                  onAddEntries={(newList) => {
                    setDltEntries((prev) => [...prev, ...newList]);
                    setDltSummary(null);
                    setCheckError('');
                  }}
                />
              ) : (
                <TicketBuilder
                  onAddEntries={(newList) => {
                    setSsqEntries((prev) => [...prev, ...newList]);
                    setSsqSummary(null);
                    setCheckError('');
                  }}
                />
              )
            ) : (
              <OcrUploader
                lotteryType={lotteryType}
                authenticated={authenticated}
                onOpenSettings={() => setSettingsOpen(true)}
                onRecognizedSsq={handleSsqOcr}
                onRecognizedDlt={handleDltOcr}
                onRecognizedDigit={handleDigitOcr}
              />
            )}
          </div>
        </section>

        {/* 待核对号码列表 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-800 flex items-center gap-2">
              <Calculator
                className={`w-4 h-4 ${isDigit ? 'text-indigo-600' : isDlt ? 'text-amber-600' : 'text-red-600'}`}
              />
              待核对号码列表（{currentGameLabel}）
              <span className="text-xs font-normal text-slate-500">
                {currentCount} 组 · 共 {totalPendingBets} 注 · ¥{totalPendingCost}
              </span>
            </h2>
            {currentCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (isExt) {
                    setExtEntriesMap((prev) => ({ ...prev, [lotteryType]: [] }));
                    setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                  } else if (isDigit) {
                    setDigitEntriesMap((prev) => ({ ...prev, [lotteryType]: [] }));
                    setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                  } else if (isDlt) {
                    setDltEntries([]);
                    setDltSummary(null);
                  } else {
                    setSsqEntries([]);
                    setSsqSummary(null);
                  }
                }}
                className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
              >
                全部清空
              </button>
            )}
          </div>

          {currentCount === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-xl">
              请通过上方「手动选号」{isExt ? '' : '或「拍照识别」'}添加您的{currentGameLabel}号码
            </div>
          ) : isExt ? (
            <div className="space-y-2.5">
              {currentExtEntries.map((e, idx) => {
                const bets = countExtTicketBets(e);
                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                      <span className="font-semibold text-slate-500 mr-1">#{idx + 1}</span>
                      {e.lotteryType === 'kl8' && (
                        <>
                          <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-700 font-semibold">
                            选{e.pick}
                          </span>
                          {e.numbers.map((n) => (
                            <span
                              key={n}
                              className="px-1.5 py-0.5 rounded bg-teal-600 text-white font-semibold"
                            >
                              {formatBall(n)}
                            </span>
                          ))}
                        </>
                      )}
                      {e.lotteryType === 'qlc' &&
                        e.numbers.map((n) => <Ball key={n} num={n} color="red" size="sm" />)}
                      {e.lotteryType === 'qxc' &&
                        e.positions.map((pos, pIdx) => (
                          <span
                            key={pIdx}
                            className={`px-2 py-0.5 rounded border ${
                              pIdx === 6
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-teal-50 text-teal-800 border-teal-200'
                            }`}
                          >
                            {pIdx + 1}:{pos.join('/')}
                          </span>
                        ))}
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto text-xs text-slate-600">
                      <span>{bets} 注</span>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={e.multiple}
                          onChange={(ev) => {
                            const safeMult = Math.max(1, Math.min(99, Number(ev.target.value) || 1));
                            setExtEntriesMap((prev) => ({
                              ...prev,
                              [lotteryType]: prev[lotteryType].map((item, i) =>
                                i === idx ? { ...item, multiple: safeMult } : item,
                              ),
                            }));
                            setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                          }}
                          className="w-12 text-center rounded border border-slate-300 bg-white py-0.5 font-semibold text-slate-800"
                        />
                        倍
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setExtEntriesMap((prev) => ({
                            ...prev,
                            [lotteryType]: prev[lotteryType].filter((_, i) => i !== idx),
                          }));
                          setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="删除此组"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : isDigit ? (
            <div className="space-y-2.5">
              {currentDigitEntries.map((e, idx) => {
                const bets = countDigitTicketBets(e);
                const meta = DIGIT_GAME_META[lotteryType];
                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                      <span className="font-semibold text-slate-500 mr-1">#{idx + 1}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {getDigitModeLabel(e.mode)}
                      </span>
                      {e.mode === 'direct'
                        ? e.positions.map((pos, pIdx) => (
                            <span
                              key={pIdx}
                              className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200"
                            >
                              {meta.positionLabels[pIdx]}:{pos.join('/')}
                            </span>
                          ))
                        : e.positions[0].map((d) => (
                            <span
                              key={d}
                              className="w-6 h-6 rounded-md bg-indigo-600 text-white inline-flex items-center justify-center font-bold"
                            >
                              {d}
                            </span>
                          ))}
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto text-xs text-slate-600">
                      <span>{bets} 注</span>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={e.multiple}
                          onChange={(ev) => {
                            const safeMult = Math.max(1, Math.min(99, Number(ev.target.value) || 1));
                            setDigitEntriesMap((prev) => ({
                              ...prev,
                              [lotteryType]: prev[lotteryType].map((item, i) =>
                                i === idx ? { ...item, multiple: safeMult } : item,
                              ),
                            }));
                            setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                          }}
                          className="w-12 text-center rounded border border-slate-300 bg-white py-0.5 font-semibold text-slate-800"
                        />
                        倍
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setDigitEntriesMap((prev) => ({
                            ...prev,
                            [lotteryType]: prev[lotteryType].filter((_, i) => i !== idx),
                          }));
                          setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="删除此组"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : isDlt ? (
            <div className="space-y-2.5">
              {dltEntries.map((e, idx) => {
                const bets = countDltTicketBets(e);
                const typeLabel =
                  e.type === 'single' ? '单式' : e.type === 'multiple' ? '复式' : '胆拖';
                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">#{idx + 1}</span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {typeLabel}
                      </span>
                      {e.additional && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                          追加
                        </span>
                      )}
                      {e.type === 'dantuo' ? (
                        <>
                          {e.frontDan.map((n) => (
                            <Ball key={`fd-${n}`} num={n} color="red" size="sm" badge="胆" />
                          ))}
                          <span className="text-xs text-slate-400">|</span>
                          {e.frontTuo.map((n) => (
                            <Ball key={`ft-${n}`} num={n} color="red" size="sm" />
                          ))}
                        </>
                      ) : (
                        e.fronts.map((n) => <Ball key={`f-${n}`} num={n} color="red" size="sm" />)
                      )}
                      <span className="text-slate-300 font-bold">+</span>
                      {e.type === 'dantuo' ? (
                        <>
                          {e.backDan.map((n) => (
                            <Ball key={`bd-${n}`} num={n} color="blue" size="sm" badge="胆" />
                          ))}
                          {e.backDan.length > 0 && <span className="text-xs text-slate-400">|</span>}
                          {e.backTuo.map((n) => (
                            <Ball key={`bt-${n}`} num={n} color="blue" size="sm" />
                          ))}
                        </>
                      ) : (
                        e.backs.map((n) => <Ball key={`b-${n}`} num={n} color="blue" size="sm" />)
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto text-xs text-slate-600">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={e.additional}
                          onChange={(ev) => {
                            setDltEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, additional: ev.target.checked } : item,
                              ),
                            );
                            setDltSummary(null);
                          }}
                          className="accent-amber-600"
                        />
                        追加
                      </label>
                      <span>{bets} 注</span>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={e.multiple}
                          onChange={(ev) => {
                            const safeMult = Math.max(1, Math.min(99, Number(ev.target.value) || 1));
                            setDltEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, multiple: safeMult } : item,
                              ),
                            );
                            setDltSummary(null);
                          }}
                          className="w-12 text-center rounded border border-slate-300 bg-white py-0.5 font-semibold text-slate-800"
                        />
                        倍
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setDltEntries((prev) => prev.filter((_, i) => i !== idx));
                          setDltSummary(null);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="删除此组"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              {ssqEntries.map((e, idx) => {
                const bets = countTicketBets(e);
                const typeLabel =
                  e.type === 'single' ? '单式' : e.type === 'multiple' ? '复式' : '胆拖';
                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">#{idx + 1}</span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 mr-1">
                        {typeLabel}
                      </span>
                      {e.type === 'dantuo' ? (
                        <>
                          {e.redDan.map((n) => (
                            <Ball key={`d-${n}`} num={n} color="red" size="sm" badge="胆" />
                          ))}
                          <span className="text-xs text-slate-400">|</span>
                          {e.redTuo.map((n) => (
                            <Ball key={`t-${n}`} num={n} color="red" size="sm" />
                          ))}
                        </>
                      ) : (
                        e.reds.map((n) => <Ball key={`r-${n}`} num={n} color="red" size="sm" />)
                      )}
                      <span className="text-slate-300 font-bold">+</span>
                      {(e.type === 'single' ? [e.blue] : e.blues).map((n) => (
                        <Ball key={`b-${n}`} num={n} color="blue" size="sm" />
                      ))}
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto text-xs text-slate-600">
                      <span>{bets} 注</span>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={e.multiple}
                          onChange={(ev) => {
                            const safeMult = Math.max(1, Math.min(99, Number(ev.target.value) || 1));
                            setSsqEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, multiple: safeMult } : item,
                              ),
                            );
                            setSsqSummary(null);
                          }}
                          className="w-12 text-center rounded border border-slate-300 bg-white py-0.5 font-semibold text-slate-800"
                        />
                        倍
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setSsqEntries((prev) => prev.filter((_, i) => i !== idx));
                          setSsqSummary(null);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="删除此组"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {checkError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {checkError}
            </p>
          )}

          <button
            type="button"
            disabled={checking || currentCount === 0 || !currentIssue}
            onClick={handleCheck}
            className={`w-full py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-50 transition flex items-center justify-center gap-2 shadow-sm cursor-pointer ${accentBtn}`}
          >
            {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            核对{currentGameLabel}第 {currentIssue || '—'} 期中奖结果
          </button>
        </section>

        {/* 中奖结果面板 */}
        {isExt ? (
          currentExtSummary && <ExtResultPanel summary={currentExtSummary} />
        ) : isDigit ? (
          currentDigitSummary && <DigitResultPanel summary={currentDigitSummary} />
        ) : isDlt ? (
          dltSummary && <DltResultPanel summary={dltSummary} />
        ) : (
          ssqSummary && <ResultPanel summary={ssqSummary} />
        )}

        {/* 合规广告位（仅配置 VITE_ADSENSE_CLIENT 与 slot 时显示） */}
        <AdSlot slotId={import.meta.env.VITE_ADSENSE_SLOT_MAIN as string | undefined} />

        {/* 冷热号统计与历期开奖归档 */}
        <StatsAndHistoryPanel
          lotteryType={lotteryType}
          ssqDraws={ssqDraws}
          dltDraws={dltDraws}
          digitDraws={currentDigitDraws}
          extDraws={currentExtDraws}
          onJumpToIssue={(issue) => {
            if (isExt) {
              setExtIssueMap((prev) => ({ ...prev, [lotteryType]: issue }));
              setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
            } else if (isDigit) {
              setDigitIssueMap((prev) => ({ ...prev, [lotteryType]: issue }));
              setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
            } else if (isDlt) {
              setSelectedDltIssue(issue);
              setDltSummary(null);
            } else {
              setSelectedSsqIssue(issue);
              setSsqSummary(null);
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* 开奖时间、中奖概率与个税科普 */}
        <GuideSection />
      </main>

      <footer className="py-6 px-4 text-center text-xs text-slate-400 space-y-2 border-t border-slate-200/70 bg-white/60">
        <div className="flex flex-wrap items-center justify-center gap-4 text-slate-500">
          <button
            type="button"
            onClick={() => setLegalDoc('privacy')}
            className="hover:text-slate-800 hover:underline cursor-pointer"
          >
            隐私政策
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc('disclaimer')}
            className="hover:text-slate-800 hover:underline cursor-pointer"
          >
            免责声明
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc('about')}
            className="hover:text-slate-800 hover:underline cursor-pointer"
          >
            关于 6luck
          </button>
        </div>
        <p>
          6luck · 运行于 Cloudflare Workers + D1 + Workers AI · 仅提供官方开奖查询与算奖工具，不提供购彩服务，兑奖请以官方公告为准
        </p>
      </footer>

      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        adminConfigured={adminConfigured}
        authenticated={authenticated}
        onAuthChange={setAuthenticated}
        initialLottery={lotteryType}
        onSynced={() => {
          loadSsqDraws();
          loadDltDraws();
          loadDigitDraws('fc3d');
          loadDigitDraws('pl3');
          loadDigitDraws('pl5');
          loadExtDraws('kl8');
          loadExtDraws('qlc');
          loadExtDraws('qxc');
        }}
      />
    </div>
  );
}
