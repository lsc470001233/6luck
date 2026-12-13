import {
  Bookmark,
  BookmarkCheck,
  Camera,
  Check,
  Grid2x2,
  Loader2,
  PlusCircle,
  Settings,
  ShieldCheck,
  Trash2,
  Wallet,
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
  ExtOcrResult,
  ExtTicketEntry,
  LotteryType,
  MultiIssueCheckSummary,
  OcrResult,
  TicketEntry,
} from '../shared/types';
import {
  checkDigitTickets,
  checkDltTickets,
  checkExtTickets,
  checkMultiIssues,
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
import { LedgerModal } from './components/LedgerModal';
import { LegalModal, type LegalDocType } from './components/LegalModal';
import { MultiIssueResultPanel } from './components/MultiIssueResultPanel';
import { OcrUploader } from './components/OcrUploader';
import { ResultPanel } from './components/ResultPanel';
import { SettingsModal } from './components/SettingsModal';
import { StatsAndHistoryPanel } from './components/StatsAndHistoryPanel';
import { TicketBuilder } from './components/TicketBuilder';
import { addLedgerEntry } from './lib/ledger';
import { loadWatchlist, saveWatchlist } from './lib/watchlist';

const LOTTERY_TABS: Array<{ id: LotteryType; label: string; activeClass: string }> = [
  { id: 'ssq', label: '双色球', activeClass: 'bg-[#111827] text-white' },
  { id: 'dlt', label: '大乐透', activeClass: 'bg-[#B45309] text-white' },
  { id: 'fc3d', label: '福彩3D', activeClass: 'bg-[#3730A3] text-white' },
  { id: 'pl3', label: '排列3', activeClass: 'bg-[#3730A3] text-white' },
  { id: 'pl5', label: '排列5', activeClass: 'bg-[#3730A3] text-white' },
  { id: 'kl8', label: '快乐8', activeClass: 'bg-[#0F766E] text-white' },
  { id: 'qlc', label: '七乐彩', activeClass: 'bg-[#0F766E] text-white' },
  { id: 'qxc', label: '七星彩', activeClass: 'bg-[#0F766E] text-white' },
];

function isDigitGame(t: LotteryType): t is DigitLotteryType {
  return t === 'fc3d' || t === 'pl3' || t === 'pl5';
}

function isExtGame(t: LotteryType): t is ExtLotteryType {
  return t === 'kl8' || t === 'qlc' || t === 'qxc';
}

const VALID_LOTTERIES: LotteryType[] = ['ssq', 'dlt', 'fc3d', 'pl3', 'pl5', 'kl8', 'qlc', 'qxc'];

function getLotteryFromPath(): LotteryType {
  const seg = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  return VALID_LOTTERIES.includes(seg as LotteryType) ? (seg as LotteryType) : 'ssq';
}

export default function App() {
  const [lotteryType, setLotteryType] = useState<LotteryType>(() => getLotteryFromPath());
  const [watchlistTick, setWatchlistTick] = useState(0);
  const [watchlistNotice, setWatchlistNotice] = useState('');

  const switchLottery = useCallback((next: LotteryType) => {
    setLotteryType(next);
    setCheckError('');
    setWatchlistNotice('');
    setMultiSummary(null);
    setLedgerRecorded(false);
    const targetPath = `/${next}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setLotteryType(getLotteryFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  // 每日数字彩状态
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

  // 扩展数字彩状态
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
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [activeTab, setActiveTab] = useState<'manual' | 'ocr'>('manual');
  const [chaseCount, setChaseCount] = useState<1 | 5 | 10>(1);
  const [multiSummary, setMultiSummary] = useState<MultiIssueCheckSummary | null>(null);
  const [ledgerRecorded, setLedgerRecorded] = useState(false);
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

  const handleExtOcr = (result: ExtOcrResult) => {
    if (!isExt) return;
    if (result.issue && currentExtDraws.some((d) => d.issue === result.issue)) {
      setExtIssueMap((prev) => ({ ...prev, [lotteryType]: result.issue! }));
    }
    if (result.entries.length > 0) {
      setExtEntriesMap((prev) => ({
        ...prev,
        [lotteryType]: [...prev[lotteryType], ...result.entries],
      }));
      setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
      setCheckError('');
    }
  };

  const savedWatchlistCount = (() => {
    void watchlistTick;
    return loadWatchlist<unknown>(lotteryType).length;
  })();

  const handleSaveWatchlist = () => {
    if (isExt) saveWatchlist(lotteryType, currentExtEntries);
    else if (isDigit) saveWatchlist(lotteryType, currentDigitEntries);
    else if (isDlt) saveWatchlist('dlt', dltEntries);
    else saveWatchlist('ssq', ssqEntries);
    setWatchlistTick((t) => t + 1);
    setWatchlistNotice(`已保存 ${currentCount} 组${currentGameLabel}守号`);
  };

  const handleLoadWatchlist = () => {
    if (isExt) {
      const saved = loadWatchlist<ExtTicketEntry>(lotteryType);
      if (saved.length > 0) {
        setExtEntriesMap((prev) => ({ ...prev, [lotteryType]: saved }));
        setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
        setWatchlistNotice(`已载入 ${saved.length} 组守号`);
      }
    } else if (isDigit) {
      const saved = loadWatchlist<DigitTicketEntry>(lotteryType);
      if (saved.length > 0) {
        setDigitEntriesMap((prev) => ({ ...prev, [lotteryType]: saved }));
        setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
        setWatchlistNotice(`已载入 ${saved.length} 组守号`);
      }
    } else if (isDlt) {
      const saved = loadWatchlist<DltTicketEntry>('dlt');
      if (saved.length > 0) {
        setDltEntries(saved);
        setDltSummary(null);
        setWatchlistNotice(`已载入 ${saved.length} 组守号`);
      }
    } else {
      const saved = loadWatchlist<TicketEntry>('ssq');
      if (saved.length > 0) {
        setSsqEntries(saved);
        setSsqSummary(null);
        setWatchlistNotice(`已载入 ${saved.length} 组守号`);
      }
    }
    setCheckError('');
  };

  const handleCheck = async () => {
    setCheckError('');
    setLedgerRecorded(false);
    setChecking(true);
    try {
      const currentEntries: unknown[] = isExt
        ? currentExtEntries
        : isDigit
          ? currentDigitEntries
          : isDlt
            ? dltEntries
            : ssqEntries;

      if (currentEntries.length === 0) {
        setCheckError(`请先添加至少一组${currentGameLabel}号码或拍照识别`);
        return;
      }

      if (chaseCount > 1) {
        const allIssues = isExt
          ? currentExtDraws.map((d) => d.issue)
          : isDigit
            ? currentDigitDraws.map((d) => d.issue)
            : isDlt
              ? dltDraws.map((d) => d.issue)
              : ssqDraws.map((d) => d.issue);
        const startIdx = currentIssue ? Math.max(0, allIssues.indexOf(currentIssue)) : 0;
        const targetIssues = allIssues.slice(startIdx, startIdx + chaseCount);
        const res = await checkMultiIssues(lotteryType, targetIssues, currentEntries);
        setMultiSummary(res);
        return;
      }

      setMultiSummary(null);
      if (isExt) {
        const res = await checkExtTickets(lotteryType, selectedExtDraw?.issue, currentExtEntries);
        setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: res }));
      } else if (isDigit) {
        const res = await checkDigitTickets(lotteryType, selectedDigitDraw?.issue, currentDigitEntries);
        setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: res }));
      } else if (isDlt) {
        const res = await checkDltTickets(selectedDltDraw?.issue, dltEntries);
        setDltSummary(res);
      } else {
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

  useEffect(() => {
    document.title = `${currentGameLabel}开奖与智能查奖 · 6luck`;
  }, [currentGameLabel]);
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
    ? 'bg-[#0F766E] hover:bg-[#115E59]'
    : isDigit
      ? 'bg-[#3730A3] hover:bg-[#312E81]'
      : isDlt
        ? 'bg-[#B45309] hover:bg-[#92400E]'
        : 'bg-[#C81E1E] hover:bg-[#A81818]';

  const accentTabActive = isExt
    ? 'border-[#0F766E] text-[#0F766E]'
    : isDigit
      ? 'border-[#3730A3] text-[#3730A3]'
      : isDlt
        ? 'border-[#B45309] text-[#B45309]'
        : 'border-[#C81E1E] text-[#C81E1E]';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      {/* 紧凑单行顶栏 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E6ED]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2.5 shrink-0">
            <span className="text-[22px] font-extrabold tracking-[-0.04em] text-[#111827]">
              6luck
            </span>
            <span className="hidden md:inline text-[13px] font-medium text-[#4B5563]">
              数字彩开奖与查奖
            </span>
          </div>

          <nav
            aria-label="彩种切换"
            className="flex items-center gap-1 overflow-x-auto py-1 no-scrollbar"
          >
            {LOTTERY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchLottery(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap motion-snappy cursor-pointer ${
                  lotteryType === tab.id
                    ? tab.activeClass
                    : 'text-[#4B5563] hover:text-[#111827] hover:bg-[#EEF1F5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLedgerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold border border-[#D4DAE3] bg-white text-[#111827] hover:bg-[#F6F7F9] motion-snappy cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span className="hidden sm:inline">账本</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold border motion-snappy cursor-pointer ${
                authenticated
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-white border-[#D4DAE3] text-[#111827] hover:bg-[#F6F7F9]'
              }`}
            >
              {authenticated ? <ShieldCheck className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
              <span className="hidden sm:inline">{authenticated ? '管理设置' : '设置'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 主体容器 */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* 全宽开奖公告舞台 */}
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

        {/* 12 列非对称工作台：左 8 列选号与结果 + 右 4 列吸顶实体票据核对单 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            <section className="rounded-2xl bg-white border border-[#E2E6ED] overflow-hidden">
              <div className="flex border-b border-[#E2E6ED] px-2 bg-[#FAFBFC]">
                <button
                  type="button"
                  onClick={() => setActiveTab('manual')}
                  className={`px-5 py-3.5 text-[15px] font-semibold inline-flex items-center gap-2 border-b-2 -mb-px motion-snappy cursor-pointer ${
                    activeTab === 'manual'
                      ? accentTabActive
                      : 'border-transparent text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  <Grid2x2 className="w-4 h-4" />
                  手动选号与粘贴
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ocr')}
                  className={`px-5 py-3.5 text-[15px] font-semibold inline-flex items-center gap-2 border-b-2 -mb-px motion-snappy cursor-pointer ${
                    activeTab === 'ocr'
                      ? accentTabActive
                      : 'border-transparent text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  拍照识别票面
                </button>
              </div>

              <div className="p-5 sm:p-6">
                {activeTab === 'manual' ? (
                  isExt ? (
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
                  ) : isDigit ? (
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
                    onRecognizedExt={handleExtOcr}
                  />
                )}
              </div>
            </section>

            {/* 中奖结果面板紧贴工作台下方 */}
            {multiSummary ? (
              <div className="space-y-3">
                <MultiIssueResultPanel summary={multiSummary} gameLabel={currentGameLabel} />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={ledgerRecorded}
                    onClick={() => {
                      addLedgerEntry({
                        lotteryType,
                        lotteryLabel: currentGameLabel,
                        issueLabel: `追号 ${multiSummary.checkedCount} 期（${multiSummary.items[multiSummary.items.length - 1]?.issue ?? ''}–${multiSummary.items[0]?.issue ?? ''}）`,
                        cost: multiSummary.totalCost,
                        netPrize: multiSummary.totalNet,
                      });
                      setLedgerRecorded(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D4DAE3] bg-white text-[13px] font-semibold text-[#111827] hover:bg-[#FAFBFC] disabled:opacity-50 cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {ledgerRecorded ? '已记入购彩账本' : '将本次追号结果记入账本'}
                  </button>
                </div>
              </div>
            ) : (
              (() => {
                const activeSingle = isExt
                  ? currentExtSummary
                  : isDigit
                    ? currentDigitSummary
                    : isDlt
                      ? dltSummary
                      : ssqSummary;
                if (!activeSingle) return null;
                return (
                  <div className="space-y-3">
                    {isExt && currentExtSummary && <ExtResultPanel summary={currentExtSummary} />}
                    {isDigit && currentDigitSummary && (
                      <DigitResultPanel summary={currentDigitSummary} />
                    )}
                    {isDlt && dltSummary && <DltResultPanel summary={dltSummary} />}
                    {!isExt && !isDigit && !isDlt && ssqSummary && (
                      <ResultPanel summary={ssqSummary} />
                    )}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={ledgerRecorded}
                        onClick={() => {
                          addLedgerEntry({
                            lotteryType,
                            lotteryLabel: currentGameLabel,
                            issueLabel: `第 ${activeSingle.draw.issue} 期`,
                            cost: activeSingle.totalCost,
                            netPrize: activeSingle.totalNet,
                          });
                          setLedgerRecorded(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D4DAE3] bg-white text-[13px] font-semibold text-[#111827] hover:bg-[#FAFBFC] disabled:opacity-50 cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4" />
                        {ledgerRecorded ? '已记入购彩账本' : '将本次结果记入账本'}
                      </button>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          {/* 右侧 4 列吸顶实体票据核对单 */}
          <aside className="lg:col-span-4 lg:sticky lg:top-22 rounded-2xl bg-white border border-[#E2E6ED] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E6ED] flex items-center justify-between bg-[#FAFBFC]">
              <div>
                <h2 className="text-[17px] font-bold text-[#111827]">投注核对单</h2>
                <p className="text-[13px] text-[#4B5563]">
                  {currentGameLabel} · 第 {currentIssue || '—'} 期
                </p>
              </div>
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
                  className="text-[13px] font-medium text-[#4B5563] hover:text-[#C81E1E] motion-snappy cursor-pointer"
                >
                  清空
                </button>
              )}
            </div>

            <div className="px-5 py-2.5 border-b border-[#E2E6ED] bg-white flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <button
                type="button"
                disabled={savedWatchlistCount === 0}
                onClick={handleLoadWatchlist}
                className="inline-flex items-center gap-1.5 font-medium text-[#111827] hover:text-[#C81E1E] disabled:opacity-40 motion-snappy cursor-pointer"
              >
                <BookmarkCheck className="w-4 h-4" />
                载入守号{savedWatchlistCount > 0 ? `（${savedWatchlistCount} 组）` : '（空）'}
              </button>
              <button
                type="button"
                disabled={currentCount === 0}
                onClick={handleSaveWatchlist}
                className="inline-flex items-center gap-1 font-medium text-[#4B5563] hover:text-[#111827] disabled:opacity-40 motion-snappy cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                存为守号
              </button>
            </div>
            {watchlistNotice && (
              <div className="px-5 py-2 text-[13px] text-emerald-800 bg-emerald-50 border-b border-emerald-100">
                {watchlistNotice}
              </div>
            )}

            <div className="max-h-[420px] overflow-y-auto divide-y divide-[#E2E6ED]">
              {currentCount === 0 ? (
                <div className="px-5 py-12 text-center text-[14px] text-[#4B5563]">
                  尚未添加号码，请在左侧选号盘或拍照识图添加。
                </div>
              ) : isExt ? (
                currentExtEntries.map((e, idx) => {
                  const bets = countExtTicketBets(e);
                  return (
                    <div key={idx} className="px-5 py-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-[13px] text-[#4B5563]">
                        <span className="font-semibold text-[#111827]">
                          第 {idx + 1} 组{e.lotteryType === 'kl8' ? ` · 选${e.pick}` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{bets} 注</span>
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
                            className="w-12 text-center rounded-md border border-[#D4DAE3] py-0.5 text-[13px] font-semibold text-[#111827]"
                          />
                          <span>倍</span>
                          <button
                            type="button"
                            onClick={() => {
                              setExtEntriesMap((prev) => ({
                                ...prev,
                                [lotteryType]: prev[lotteryType].filter((_, i) => i !== idx),
                              }));
                              setExtSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                            }}
                            className="p-1 text-slate-400 hover:text-[#C81E1E] cursor-pointer"
                            title="删除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[13px] tabular-nums">
                        {e.lotteryType === 'kl8' &&
                          e.numbers.map((n) => (
                            <span
                              key={n}
                              className="px-1.5 py-0.5 rounded-md bg-teal-50 text-[#0F766E] font-semibold"
                            >
                              {formatBall(n)}
                            </span>
                          ))}
                        {e.lotteryType === 'qlc' &&
                          e.numbers.map((n) => <Ball key={n} num={n} color="red" size="sm" />)}
                        {e.lotteryType === 'qxc' &&
                          e.positions.map((pos, pIdx) => (
                            <span
                              key={pIdx}
                              className={`px-1.5 py-0.5 rounded-md font-semibold ${
                                pIdx === 6
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-teal-50 text-[#0F766E]'
                              }`}
                            >
                              {pos.join('/')}
                            </span>
                          ))}
                      </div>
                    </div>
                  );
                })
              ) : isDigit ? (
                currentDigitEntries.map((e, idx) => {
                  const bets = countDigitTicketBets(e);
                  const meta = DIGIT_GAME_META[lotteryType];
                  return (
                    <div key={idx} className="px-5 py-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-[13px] text-[#4B5563]">
                        <span className="font-semibold text-[#111827]">
                          第 {idx + 1} 组 · {getDigitModeLabel(e.mode)}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{bets} 注</span>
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
                            className="w-12 text-center rounded-md border border-[#D4DAE3] py-0.5 text-[13px] font-semibold text-[#111827]"
                          />
                          <span>倍</span>
                          <button
                            type="button"
                            onClick={() => {
                              setDigitEntriesMap((prev) => ({
                                ...prev,
                                [lotteryType]: prev[lotteryType].filter((_, i) => i !== idx),
                              }));
                              setDigitSummaryMap((prev) => ({ ...prev, [lotteryType]: null }));
                            }}
                            className="p-1 text-slate-400 hover:text-[#C81E1E] cursor-pointer"
                            title="删除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[13px] tabular-nums">
                        {e.mode === 'direct'
                          ? e.positions.map((pos, pIdx) => (
                              <span
                                key={pIdx}
                                className="px-2 py-0.5 rounded-md bg-indigo-50 text-[#3730A3] font-semibold"
                              >
                                {meta.positionLabels[pIdx]}:{pos.join('/')}
                              </span>
                            ))
                          : e.positions[0].map((d) => (
                              <Ball key={d} num={d} color="indigo" size="sm" unpadded />
                            ))}
                      </div>
                    </div>
                  );
                })
              ) : isDlt ? (
                dltEntries.map((e, idx) => {
                  const bets = countDltTicketBets(e);
                  const typeLabel =
                    e.type === 'single' ? '单式' : e.type === 'multiple' ? '复式' : '胆拖';
                  return (
                    <div key={idx} className="px-5 py-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-[13px] text-[#4B5563]">
                        <span className="font-semibold text-[#111827]">
                          第 {idx + 1} 组 · {typeLabel}
                          {e.additional ? ' · 追加' : ''}
                        </span>
                        <div className="flex items-center gap-2">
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
                              className="accent-[#B45309]"
                            />
                            追加
                          </label>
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
                            className="w-12 text-center rounded-md border border-[#D4DAE3] py-0.5 text-[13px] font-semibold text-[#111827]"
                          />
                          <span>倍</span>
                          <button
                            type="button"
                            onClick={() => {
                              setDltEntries((prev) => prev.filter((_, i) => i !== idx));
                              setDltSummary(null);
                            }}
                            className="p-1 text-slate-400 hover:text-[#C81E1E] cursor-pointer"
                            title="删除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {e.type === 'dantuo' ? (
                          <>
                            {e.frontDan.map((n) => (
                              <Ball key={`fd-${n}`} num={n} color="amber" size="sm" badge="胆" />
                            ))}
                            <span className="text-slate-300">|</span>
                            {e.frontTuo.map((n) => (
                              <Ball key={`ft-${n}`} num={n} color="amber" size="sm" />
                            ))}
                          </>
                        ) : (
                          e.fronts.map((n) => <Ball key={`f-${n}`} num={n} color="amber" size="sm" />)
                        )}
                        <span className="text-slate-300 font-bold">+</span>
                        {e.type === 'dantuo' ? (
                          <>
                            {e.backDan.map((n) => (
                              <Ball key={`bd-${n}`} num={n} color="blue" size="sm" badge="胆" />
                            ))}
                            {e.backTuo.map((n) => (
                              <Ball key={`bt-${n}`} num={n} color="blue" size="sm" />
                            ))}
                          </>
                        ) : (
                          e.backs.map((n) => <Ball key={`b-${n}`} num={n} color="blue" size="sm" />)
                        )}
                        <span className="ml-auto text-[13px] text-[#4B5563]">{bets} 注</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                ssqEntries.map((e, idx) => {
                  const bets = countTicketBets(e);
                  const typeLabel =
                    e.type === 'single' ? '单式' : e.type === 'multiple' ? '复式' : '胆拖';
                  return (
                    <div key={idx} className="px-5 py-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-[13px] text-[#4B5563]">
                        <span className="font-semibold text-[#111827]">
                          第 {idx + 1} 组 · {typeLabel}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{bets} 注</span>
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
                            className="w-12 text-center rounded-md border border-[#D4DAE3] py-0.5 text-[13px] font-semibold text-[#111827]"
                          />
                          <span>倍</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSsqEntries((prev) => prev.filter((_, i) => i !== idx));
                              setSsqSummary(null);
                            }}
                            className="p-1 text-slate-400 hover:text-[#C81E1E] cursor-pointer"
                            title="删除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {e.type === 'dantuo' ? (
                          <>
                            {e.redDan.map((n) => (
                              <Ball key={`d-${n}`} num={n} color="red" size="sm" badge="胆" />
                            ))}
                            <span className="text-slate-300">|</span>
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
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-5 border-t border-[#E2E6ED] bg-[#FAFBFC] space-y-3.5">
              {/* 单期 / 多期追号模式切换 */}
              <div className="grid grid-cols-3 rounded-xl bg-[#EEF1F5] p-1 text-[13px] font-semibold">
                {([1, 5, 10] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setChaseCount(n);
                      setMultiSummary(null);
                    }}
                    className={`py-1.5 rounded-lg motion-snappy cursor-pointer ${
                      chaseCount === n ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563]'
                    }`}
                  >
                    {n === 1 ? '核对单期' : `追号近${n}期`}
                  </button>
                ))}
              </div>

              <div className="flex items-baseline justify-between text-[14px]">
                <span className="text-[#4B5563]">
                  合计 {currentCount} 组 · {totalPendingBets} 注{chaseCount > 1 ? ` × ${chaseCount} 期` : ''}
                </span>
                <span className="text-lg font-bold text-[#111827] tabular-nums">
                  ¥{(totalPendingCost * chaseCount).toLocaleString('zh-CN')}
                </span>
              </div>

              {checkError && (
                <p className="text-[13px] text-[#C81E1E] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {checkError}
                </p>
              )}

              <button
                type="button"
                disabled={checking || currentCount === 0 || !currentIssue}
                onClick={handleCheck}
                className={`w-full py-3 rounded-xl text-white font-semibold text-[15px] disabled:opacity-45 motion-snappy flex items-center justify-center gap-2 shadow-sm cursor-pointer ${accentBtn}`}
              >
                {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {chaseCount === 1
                  ? `核对第 ${currentIssue || '—'} 期中奖结果`
                  : `批量核对近 ${chaseCount} 期追号`}
              </button>
            </div>
          </aside>
        </div>

        {/* 合规广告位（仅配置环境变量时显示） */}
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

      <footer className="py-8 px-4 sm:px-6 text-center text-[13px] text-[#4B5563] space-y-2.5 border-t border-[#E2E6ED] bg-white">
        <div className="flex flex-wrap items-center justify-center gap-6 font-medium text-[#111827]">
          <button
            type="button"
            onClick={() => setLegalDoc('privacy')}
            className="hover:underline cursor-pointer"
          >
            隐私政策
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc('disclaimer')}
            className="hover:underline cursor-pointer"
          >
            免责声明
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc('about')}
            className="hover:underline cursor-pointer"
          >
            关于 6luck
          </button>
        </div>
        <p>
          6luck 仅提供中国福利彩票与体育彩票公开开奖查询与算奖辅助，不提供购彩服务，兑奖请以官方公告为准。
        </p>
      </footer>

      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
      <LedgerModal open={ledgerOpen} onClose={() => setLedgerOpen(false)} />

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
