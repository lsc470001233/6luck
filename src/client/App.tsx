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
import { countDltTicketBets, DLT_ADD_PRICE, DLT_BASE_PRICE } from '../shared/dlt';
import { BET_UNIT_PRICE, countTicketBets } from '../shared/ssq';
import type {
  CheckSummary,
  DltCheckSummary,
  DltDrawRecord,
  DltOcrResult,
  DltTicketEntry,
  DrawRecord,
  LotteryType,
  OcrResult,
  TicketEntry,
} from '../shared/types';
import {
  checkDltTickets,
  checkTickets,
  fetchDltDraws,
  fetchDraws,
  fetchLatestDltDraw,
  fetchLatestDraw,
  getAuthStatus,
} from './api';
import { Ball } from './components/Ball';
import { DltDrawBanner } from './components/DltDrawBanner';
import { DltResultPanel } from './components/DltResultPanel';
import { DltTicketBuilder } from './components/DltTicketBuilder';
import { DrawBanner } from './components/DrawBanner';
import { OcrUploader } from './components/OcrUploader';
import { ResultPanel } from './components/ResultPanel';
import { SettingsModal } from './components/SettingsModal';
import { TicketBuilder } from './components/TicketBuilder';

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

  // 鉴权与通用状态
  const [adminConfigured, setAdminConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
    }
  }, [lotteryType, dltLoadedOnce, loadDltDraws]);

  const selectedSsqDraw =
    ssqDraws.find((d) => d.issue === selectedSsqIssue) ?? ssqDraws[0] ?? null;
  const selectedDltDraw =
    dltDraws.find((d) => d.issue === selectedDltIssue) ?? dltDraws[0] ?? null;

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

  const handleCheck = async () => {
    setCheckError('');
    setChecking(true);
    try {
      if (lotteryType === 'dlt') {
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

  const isDlt = lotteryType === 'dlt';
  const currentIssue = isDlt ? selectedDltDraw?.issue : selectedSsqDraw?.issue;
  const currentCount = isDlt ? dltEntries.length : ssqEntries.length;

  const totalPendingBets = isDlt
    ? dltEntries.reduce((sum, e) => sum + countDltTicketBets(e) * e.multiple, 0)
    : ssqEntries.reduce((sum, e) => sum + countTicketBets(e) * e.multiple, 0);

  const totalPendingCost = isDlt
    ? dltEntries.reduce(
        (sum, e) => sum + countDltTicketBets(e) * (e.additional ? DLT_ADD_PRICE : DLT_BASE_PRICE) * e.multiple,
        0,
      )
    : totalPendingBets * BET_UNIT_PRICE;

  return (
    <div className="min-h-screen flex flex-col">
      {/* 顶栏 */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-8 h-8 rounded-xl text-white font-bold flex items-center justify-center shadow-sm text-sm ${
                isDlt
                  ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                  : 'bg-gradient-to-br from-red-500 to-rose-600'
              }`}
            >
              6L
            </span>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight text-base">6luck 彩票查奖</h1>
              <p className="text-[11px] text-slate-500 leading-tight">
                开奖同步 · 拍照识图 · 全玩法算奖
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* 彩种切换胶囊 */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setLotteryType('ssq');
                  setCheckError('');
                }}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  !isDlt
                    ? 'bg-white text-red-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                双色球
              </button>
              <button
                type="button"
                onClick={() => {
                  setLotteryType('dlt');
                  setCheckError('');
                }}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  isDlt
                    ? 'bg-white text-amber-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                大乐透
              </button>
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
              <span className="hidden sm:inline">{authenticated ? '已登录设置' : '设置'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 主体 */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-6">
        {isDlt ? (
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
                activeTab === 'manual'
                  ? isDlt
                    ? 'border-amber-600 text-amber-700 bg-white'
                    : 'border-red-600 text-red-600 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
              手动选号 / 粘贴
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ocr')}
              className={`flex-1 py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition cursor-pointer ${
                activeTab === 'ocr'
                  ? isDlt
                    ? 'border-amber-600 text-amber-700 bg-white'
                    : 'border-red-600 text-red-600 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Camera className="w-4 h-4" />
              拍照 / 传图识别
            </button>
          </div>

          <div className="p-5 sm:p-6">
            {activeTab === 'manual' ? (
              isDlt ? (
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
              />
            )}
          </div>
        </section>

        {/* 待核对号码列表 */}
        <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-800 flex items-center gap-2">
              <Calculator className={`w-4 h-4 ${isDlt ? 'text-amber-600' : 'text-red-600'}`} />
              待核对号码列表（{isDlt ? '超级大乐透' : '双色球'}）
              <span className="text-xs font-normal text-slate-500">
                {currentCount} 组 · 共 {totalPendingBets} 注 · ¥{totalPendingCost}
              </span>
            </h2>
            {currentCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (isDlt) {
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
              请通过上方「手动选号」或「拍照识别」添加您的{isDlt ? '超级大乐透' : '双色球'}号码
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
            className={`w-full py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-50 transition flex items-center justify-center gap-2 shadow-sm cursor-pointer ${
              isDlt ? 'bg-amber-600 hover:bg-amber-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {checking ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            核对{isDlt ? '大乐透' : '双色球'}第 {currentIssue || '—'} 期中奖结果
          </button>
        </section>

        {/* 中奖结果面板 */}
        {isDlt ? (
          dltSummary && <DltResultPanel summary={dltSummary} />
        ) : (
          ssqSummary && <ResultPanel summary={ssqSummary} />
        )}
      </main>

      <footer className="py-6 text-center text-xs text-slate-400">
        6luck · 运行于 Cloudflare Workers + D1 + Workers AI · 仅提供官方开奖查询与算奖工具，不提供购彩服务，兑奖请以官方公告为准
      </footer>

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
        }}
      />
    </div>
  );
}
