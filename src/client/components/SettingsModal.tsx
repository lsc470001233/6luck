import {
  Bell,
  CheckCircle2,
  Clock,
  Database,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  TestTube2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  DltSyncSourcePriority,
  LotteryType,
  NotifyChannelType,
  OcrPriority,
  PublicSettings,
  SyncSourcePriority,
} from '../../shared/types';
import {
  agreeWorkersAi,
  getSettings,
  loginAdmin,
  logoutAdmin,
  saveSettings,
  syncDraws,
  testExternalApi,
  testNotifyChannel,
} from '../api';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  adminConfigured: boolean;
  authenticated: boolean;
  onAuthChange: (authed: boolean) => void;
  onSynced: () => void;
  initialLottery?: LotteryType;
}

const OCR_PRIORITY_OPTIONS: Array<{ value: OcrPriority; label: string; desc: string }> = [
  {
    value: 'workers_ai_first',
    label: '优先 Workers AI（失败自动回退外部 API）',
    desc: '默认选项：优先用 Cloudflare 内置视觉模型，识别失败时自动切外部 API',
  },
  {
    value: 'external_first',
    label: '优先外部视觉 API（失败自动回退 Workers AI）',
    desc: '配置外部 API 后推荐：优先用通义千问 VL / Gemini / GPT 等高精度识别',
  },
  {
    value: 'workers_ai_only',
    label: '仅使用 Cloudflare Workers AI',
    desc: '不调用任何外部 API',
  },
  {
    value: 'external_only',
    label: '仅使用外部视觉 API',
    desc: '仅调用下方配置的 OpenAI 兼容视觉接口',
  },
];

const SSQ_SOURCE_OPTIONS: Array<{ value: SyncSourcePriority; label: string }> = [
  { value: '500_first', label: '优先 500 彩票网 → 失败回退福彩官网（Cloudflare 推荐）' },
  { value: 'cwl_first', label: '优先福彩官网 → 失败回退 500 彩票网' },
  { value: 'custom_first', label: '优先自定义 JSON 接口 → 失败回退官网/500' },
  { value: '500_only', label: '仅使用 500 彩票网接口' },
  { value: 'cwl_only', label: '仅使用福彩官网接口' },
  { value: 'custom_only', label: '仅使用自定义 JSON 接口' },
];

const DLT_SOURCE_OPTIONS: Array<{ value: DltSyncSourcePriority; label: string }> = [
  { value: 'sporttery_first', label: '优先体彩官网 → 失败回退 500 彩票网（推荐）' },
  { value: '500_first', label: '优先 500 彩票网 → 失败回退体彩官网' },
  { value: 'custom_first', label: '优先自定义 JSON 接口 → 失败回退官网/500' },
  { value: 'sporttery_only', label: '仅使用体彩官网接口' },
  { value: '500_only', label: '仅使用 500 彩票网接口' },
  { value: 'custom_only', label: '仅使用自定义 JSON 接口' },
];

const WEEKDAYS: Array<{ value: number; label: string }> = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' },
];

export function SettingsModal({
  open,
  onClose,
  adminConfigured,
  authenticated,
  onAuthChange,
  onSynced,
  initialLottery = 'ssq',
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'sync' | 'ocr' | 'notify'>('sync');
  const [syncLotteryTab, setSyncLotteryTab] = useState<'ssq' | 'dlt' | 'digit'>(
    initialLottery === 'dlt' ? 'dlt' : initialLottery === 'ssq' ? 'ssq' : 'digit',
  );

  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(false);

  // OCR 设置
  const [ocrPriority, setOcrPriority] = useState<OcrPriority>('workers_ai_first');
  const [workersAiModel, setWorkersAiModel] = useState('@cf/meta/llama-3.2-11b-vision-instruct');
  const [guestOcrDailyLimit, setGuestOcrDailyLimit] = useState<number>(3);
  const [agreeingAi, setAgreeingAi] = useState(false);
  const [externalApiBaseUrl, setExternalApiBaseUrl] = useState('');
  const [externalApiKey, setExternalApiKey] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [externalApiModel, setExternalApiModel] = useState('');

  // 双色球拉取设置
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [syncSourcePriority, setSyncSourcePriority] = useState<SyncSourcePriority>('cwl_first');
  const [syncCwlUrl, setSyncCwlUrl] = useState('');
  const [syncBackup500Url, setSyncBackup500Url] = useState('');
  const [syncCustomUrl, setSyncCustomUrl] = useState('');
  const [syncDays, setSyncDays] = useState<number[]>([0, 2, 4]);
  const [syncTimes, setSyncTimes] = useState<string[]>(['21:30', '22:00', '22:30']);
  const [syncFetchCount, setSyncFetchCount] = useState(10);

  // 大乐透拉取设置
  const [dltSyncEnabled, setDltSyncEnabled] = useState(true);
  const [dltSyncSourcePriority, setDltSyncSourcePriority] =
    useState<DltSyncSourcePriority>('sporttery_first');
  const [dltSyncSportteryUrl, setDltSyncSportteryUrl] = useState('');
  const [dltSyncBackup500Url, setDltSyncBackup500Url] = useState('');
  const [dltSyncCustomUrl, setDltSyncCustomUrl] = useState('');
  const [dltSyncDays, setDltSyncDays] = useState<number[]>([1, 3, 6]);
  const [dltSyncTimes, setDltSyncTimes] = useState<string[]>(['21:45', '22:15', '22:45']);

  // 每日数字彩拉取设置
  const [digitSyncEnabled, setDigitSyncEnabled] = useState(true);
  const [digitSyncTimes, setDigitSyncTimes] = useState<string[]>(['21:35', '22:05']);

  // 开奖推送通知设置
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [notifyType, setNotifyType] = useState<NotifyChannelType>('bark');
  const [notifyTarget, setNotifyTarget] = useState('');
  const [clearNotifyTarget, setClearNotifyTarget] = useState(false);
  const [notifyExtra, setNotifyExtra] = useState('');
  const [testingNotify, setTestingNotify] = useState(false);

  const [newTimeInput, setNewTimeInput] = useState('21:45');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setSyncLotteryTab(initialLottery === 'dlt' ? 'dlt' : initialLottery === 'ssq' ? 'ssq' : 'digit');
    }
  }, [open, initialLottery]);

  useEffect(() => {
    if (!open || !authenticated) return;
    setLoadingSettings(true);
    setFeedback(null);
    getSettings()
      .then(({ settings: s }) => {
        setSettings(s);
        setOcrPriority(s.ocrPriority);
        setWorkersAiModel(s.workersAiModel);
        setGuestOcrDailyLimit(s.guestOcrDailyLimit);
        setExternalApiBaseUrl(s.externalApiBaseUrl);
        setExternalApiModel(s.externalApiModel);
        setExternalApiKey('');
        setClearKey(false);

        setSyncEnabled(s.syncEnabled);
        setSyncSourcePriority(s.syncSourcePriority);
        setSyncCwlUrl(s.syncCwlUrl);
        setSyncBackup500Url(s.syncBackup500Url);
        setSyncCustomUrl(s.syncCustomUrl);
        setSyncDays(s.syncDays);
        setSyncTimes(s.syncTimes);
        setSyncFetchCount(s.syncFetchCount);

        setDltSyncEnabled(s.dltSyncEnabled);
        setDltSyncSourcePriority(s.dltSyncSourcePriority);
        setDltSyncSportteryUrl(s.dltSyncSportteryUrl);
        setDltSyncBackup500Url(s.dltSyncBackup500Url);
        setDltSyncCustomUrl(s.dltSyncCustomUrl);
        setDltSyncDays(s.dltSyncDays);
        setDltSyncTimes(s.dltSyncTimes);
        setDigitSyncEnabled(s.digitSyncEnabled);
        setDigitSyncTimes(s.digitSyncTimes);
        setNotifyEnabled(s.notifyEnabled);
        setNotifyType(s.notifyType);
        setNotifyTarget('');
        setClearNotifyTarget(false);
        setNotifyExtra(s.notifyExtra);
      })
      .catch((err) => {
        setFeedback({ type: 'err', text: err instanceof Error ? err.message : '加载设置失败' });
      })
      .finally(() => setLoadingSettings(false));
  }, [open, authenticated]);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLoginLoading(true);
    try {
      await loginAdmin(password);
      setPassword('');
      onAuthChange(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '登录失败' });
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    onAuthChange(false);
    setSettings(null);
    setFeedback(null);
  };

  const toggleDay = (day: number) => {
    const setter = syncLotteryTab === 'dlt' ? setDltSyncDays : setSyncDays;
    setter((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleAddTime = () => {
    const val = newTimeInput.trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(val)) {
      setFeedback({ type: 'err', text: '请输入合法的 24 小时制时间，例如 21:30' });
      return;
    }
    const setter =
      syncLotteryTab === 'dlt'
        ? setDltSyncTimes
        : syncLotteryTab === 'digit'
          ? setDigitSyncTimes
          : setSyncTimes;
    setter((prev) => (prev.includes(val) ? prev : [...prev, val].sort()));
    setFeedback(null);
  };

  const handleRemoveTime = (t: string) => {
    const setter =
      syncLotteryTab === 'dlt'
        ? setDltSyncTimes
        : syncLotteryTab === 'digit'
          ? setDigitSyncTimes
          : setSyncTimes;
    setter((prev) => prev.filter((x) => x !== t));
  };

  const handleSave = async () => {
    setFeedback(null);
    setSaving(true);
    try {
      const { settings: updated } = await saveSettings({
        ocrPriority,
        workersAiModel,
        externalApiBaseUrl,
        externalApiKey: externalApiKey.trim() || undefined,
        clearExternalApiKey: clearKey,
        externalApiModel,
        syncEnabled,
        syncSourcePriority,
        syncCwlUrl,
        syncBackup500Url,
        syncCustomUrl,
        syncDays,
        syncTimes,
        syncFetchCount,
        dltSyncEnabled,
        dltSyncSourcePriority,
        dltSyncSportteryUrl,
        dltSyncBackup500Url,
        dltSyncCustomUrl,
        dltSyncDays,
        dltSyncTimes,
        digitSyncEnabled,
        digitSyncTimes,
        notifyEnabled,
        notifyType,
        notifyTarget: notifyTarget.trim() || undefined,
        clearNotifyTarget,
        notifyExtra,
        guestOcrDailyLimit,
      });
      setSettings(updated);
      setExternalApiKey('');
      setClearKey(false);
      setNotifyTarget('');
      setClearNotifyTarget(false);
      setFeedback({ type: 'ok', text: '全部配置已保存到 Cloudflare D1 数据库（多设备共享生效）' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestExternal = async () => {
    setFeedback(null);
    setTesting(true);
    try {
      const res = await testExternalApi();
      setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '连通性测试失败' });
    } finally {
      setTesting(false);
    }
  };

  const handleTestNotify = async () => {
    setFeedback(null);
    setTestingNotify(true);
    try {
      const res = await testNotifyChannel();
      setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '测试推送失败' });
    } finally {
      setTestingNotify(false);
    }
  };

  const handleAgreeWorkersAi = async () => {
    setFeedback(null);
    setAgreeingAi(true);
    try {
      const res = await agreeWorkersAi();
      setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '提交协议失败' });
    } finally {
      setAgreeingAi(false);
    }
  };

  const handleSync = async (count: number, target: LotteryType) => {
    setFeedback(null);
    setSyncing(true);
    try {
      const res = await syncDraws(count, target);
      const labels: Record<LotteryType, string> = {
        ssq: '双色球',
        dlt: '超级大乐透',
        fc3d: '福彩 3D',
        pl3: '排列 3',
        pl5: '排列 5',
        kl8: '快乐 8',
        qlc: '七乐彩',
        qxc: '七星彩',
      };
      setFeedback({
        type: 'ok',
        text: `${labels[target]}同步成功（数据源：${res.source}），共更新 ${res.syncedCount} 期，最新期号 ${res.latestIssue}`,
      });
      onSynced();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '同步失败' });
    } finally {
      setSyncing(false);
    }
  };

  const curDays = syncLotteryTab === 'dlt' ? dltSyncDays : syncDays;
  const curTimes =
    syncLotteryTab === 'dlt' ? dltSyncTimes : syncLotteryTab === 'digit' ? digitSyncTimes : syncTimes;
  const curEnabled =
    syncLotteryTab === 'dlt'
      ? dltSyncEnabled
      : syncLotteryTab === 'digit'
        ? digitSyncEnabled
        : syncEnabled;
  const curLastAt =
    syncLotteryTab === 'dlt'
      ? settings?.dltLastAutoSyncAt
      : syncLotteryTab === 'digit'
        ? settings?.digitLastAutoSyncAt
        : settings?.lastAutoSyncAt;
  const curLastStatus =
    syncLotteryTab === 'dlt'
      ? settings?.dltLastAutoSyncStatus
      : syncLotteryTab === 'digit'
        ? settings?.digitLastAutoSyncStatus
        : settings?.lastAutoSyncStatus;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <ShieldCheck className="w-5 h-5 text-red-600" />
            系统管理与配置
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {authenticated && (
          <div className="flex border-b border-slate-200 bg-slate-50/70 px-5">
            <button
              type="button"
              onClick={() => setActiveTab('sync')}
              className={`py-2.5 px-4 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                activeTab === 'sync'
                  ? 'border-red-600 text-red-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Database className="w-4 h-4" />
              开奖数据源与拉取时间
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ocr')}
              className={`py-2.5 px-4 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                activeTab === 'ocr'
                  ? 'border-red-600 text-red-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              识图（OCR）双引擎
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notify')}
              className={`py-2.5 px-4 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                activeTab === 'notify'
                  ? 'border-red-600 text-red-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Bell className="w-4 h-4" />
              开奖推送通知
            </button>
          </div>
        )}

        <div className="p-5 max-h-[75vh] overflow-y-auto space-y-5">
          {!adminConfigured ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800 space-y-2">
              <p className="font-semibold">尚未配置服务端管理密码</p>
              <p>
                请在 Cloudflare Dashboard 的 Worker **设置 → 运行时「变量和机密」**中添加 Secret{' '}
                <code className="px-1.5 py-0.5 bg-white rounded">ADMIN_PASSWORD</code>
                （本地开发请写入 <code className="px-1.5 py-0.5 bg-white rounded">.dev.vars</code>）。
              </p>
            </div>
          ) : !authenticated ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <p className="text-sm text-slate-600">
                输入环境变量 <code className="px-1 bg-slate-100 rounded">ADMIN_PASSWORD</code>{' '}
                验证身份后，即可解锁拍照识图、编辑各彩种开奖数据源与定时拉取计划以及配置外部视觉 API。
              </p>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">管理密码</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="请输入管理密码"
                    autoFocus
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loginLoading || !password}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loginLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                登录管理模式
              </button>
            </form>
          ) : loadingSettings ? (
            <div className="py-10 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              正在读取服务端配置...
            </div>
          ) : activeTab === 'sync' ? (
            <>
              {/* 彩种配置子切换 */}
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSyncLotteryTab('ssq')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    syncLotteryTab === 'ssq'
                      ? 'bg-white text-red-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  双色球
                </button>
                <button
                  type="button"
                  onClick={() => setSyncLotteryTab('dlt')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    syncLotteryTab === 'dlt'
                      ? 'bg-white text-amber-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  超级大乐透
                </button>
                <button
                  type="button"
                  onClick={() => setSyncLotteryTab('digit')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    syncLotteryTab === 'digit'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3D / 排列 / 快乐8 / 七乐彩 / 七星彩
                </button>
              </div>

              {/* 手动触发同步 */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">
                    立即手动同步（
                    {syncLotteryTab === 'dlt'
                      ? '超级大乐透'
                      : syncLotteryTab === 'digit'
                        ? '每日数字彩'
                        : '双色球'}
                    ）
                  </h4>
                  <p className="text-xs text-slate-500">
                    按已保存的数据源配置立即拉取开奖记录并写入 D1
                  </p>
                </div>
                {syncLotteryTab === 'digit' ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, 'fc3d')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      同步福彩 3D (30期)
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, 'pl3')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                      同步排列 3 (30期)
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, 'pl5')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                      同步排列 5 (30期)
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, 'kl8')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                    >
                      同步快乐 8 (30期)
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, 'qlc')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                    >
                      同步七乐彩 (30期)
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, 'qxc')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                    >
                      同步七星彩 (30期)
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(30, syncLotteryTab)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-medium disabled:opacity-50 cursor-pointer ${
                        syncLotteryTab === 'dlt'
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      同步最近 30 期
                    </button>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => handleSync(100, syncLotteryTab)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      初始化同步最近 100 期
                    </button>
                  </div>
                )}
                {curLastAt && (
                  <p className="text-[11px] text-slate-500 pt-1">
                    最近自动拉取：{new Date(curLastAt).toLocaleString('zh-CN')} ·{' '}
                    <span className="font-medium text-slate-700">{curLastStatus}</span>
                  </p>
                )}
              </div>

              {/* 数据源配置（双色球/大乐透） */}
              {syncLotteryTab !== 'digit' && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h4 className="text-sm font-semibold text-slate-800">
                  {syncLotteryTab === 'dlt' ? '超级大乐透数据源配置' : '双色球数据源配置'}
                </h4>

                {syncLotteryTab === 'ssq' ? (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">数据源优先级</label>
                      <select
                        value={syncSourcePriority}
                        onChange={(e) => setSyncSourcePriority(e.target.value as SyncSourcePriority)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                      >
                        {SSQ_SOURCE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        福彩官网接口地址（留空使用默认，支持 <code className="bg-slate-100 px-1 rounded">{'{count}'}</code>）
                      </label>
                      <input
                        type="url"
                        value={syncCwlUrl}
                        onChange={(e) => setSyncCwlUrl(e.target.value)}
                        placeholder="默认：https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        500 彩票网双色球地址（留空使用默认）
                      </label>
                      <input
                        type="url"
                        value={syncBackup500Url}
                        onChange={(e) => setSyncBackup500Url(e.target.value)}
                        placeholder="默认：https://datachart.500.com/ssq/history/newinc/history.php?limit={count}&sort=0"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">自定义 JSON 接口地址（可选）</label>
                      <input
                        type="url"
                        value={syncCustomUrl}
                        onChange={(e) => setSyncCustomUrl(e.target.value)}
                        placeholder="例如：https://your-proxy.example.com/ssq?count={count}"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">数据源优先级</label>
                      <select
                        value={dltSyncSourcePriority}
                        onChange={(e) =>
                          setDltSyncSourcePriority(e.target.value as DltSyncSourcePriority)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        {DLT_SOURCE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        体彩官网接口地址（留空使用默认，支持 <code className="bg-slate-100 px-1 rounded">{'{count}'}</code>）
                      </label>
                      <input
                        type="url"
                        value={dltSyncSportteryUrl}
                        onChange={(e) => setDltSyncSportteryUrl(e.target.value)}
                        placeholder="默认：https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=85&pageSize={count}..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">
                        500 彩票网大乐透地址（留空使用默认）
                      </label>
                      <input
                        type="url"
                        value={dltSyncBackup500Url}
                        onChange={(e) => setDltSyncBackup500Url(e.target.value)}
                        placeholder="默认：https://datachart.500.com/dlt/history/newinc/history.php?limit={count}&sort=0"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-600">自定义 JSON 接口地址（可选）</label>
                      <input
                        type="url"
                        value={dltSyncCustomUrl}
                        onChange={(e) => setDltSyncCustomUrl(e.target.value)}
                        placeholder="例如：https://your-proxy.example.com/dlt?count={count}"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </>
                )}
              </div>
              )}

              {/* 定时拉取时间配置 */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-red-600" />
                    <h4 className="text-sm font-semibold text-slate-800">
                      {syncLotteryTab === 'dlt'
                        ? '大乐透'
                        : syncLotteryTab === 'digit'
                          ? '3D / 排列3 / 排列5（每日）'
                          : '双色球'}
                      定时拉取计划（北京时间）
                    </h4>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={curEnabled}
                      onChange={(e) =>
                        syncLotteryTab === 'dlt'
                          ? setDltSyncEnabled(e.target.checked)
                          : syncLotteryTab === 'digit'
                            ? setDigitSyncEnabled(e.target.checked)
                            : setSyncEnabled(e.target.checked)
                      }
                      className="w-4 h-4 accent-red-600"
                    />
                    启用自动拉取
                  </label>
                </div>

                {syncLotteryTab !== 'digit' && (
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-600 block">
                    拉取星期（{syncLotteryTab === 'dlt' ? '大乐透默认周一、周三、周六开奖' : '双色球默认周二、周四、周日开奖'}）
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((d) => {
                      const active = curDays.includes(d.value);
                      return (
                        <button
                          key={d.value}
                          type="button"
                          onClick={() => toggleDay(d.value)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                            active
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs text-slate-600 block">
                    拉取时间点（北京时间，Worker 每 15 分钟检查一次）
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    {curTimes.length === 0 ? (
                      <span className="text-xs text-slate-400">未添加任何时间点</span>
                    ) : (
                      curTimes.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-mono"
                        >
                          {t}
                          <button
                            type="button"
                            onClick={() => handleRemoveTime(t)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            title="移除"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={newTimeInput}
                      onChange={(e) => setNewTimeInput(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleAddTime}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加时间点
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <label>每次定时拉取最近（双彩种通用）</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={syncFetchCount}
                    onChange={(e) =>
                      setSyncFetchCount(Math.max(1, Math.min(100, Number(e.target.value) || 10)))
                    }
                    className="w-16 text-center rounded-lg border border-slate-300 py-1 text-sm font-semibold text-slate-800"
                  />
                  <span>期开奖记录</span>
                </div>
              </div>
            </>
          ) : activeTab === 'notify' ? (
            <div className="rounded-xl border border-slate-200 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">开奖自动推送通知</h4>
                  <p className="text-xs text-slate-500">
                    定时同步到最新一期双色球或大乐透开奖后，自动推送号码到你的手机（同一期号仅推一次）
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={notifyEnabled}
                    onChange={(e) => setNotifyEnabled(e.target.checked)}
                    className="w-4 h-4 accent-red-600"
                  />
                  启用推送
                </label>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-600">推送通道</label>
                <select
                  value={notifyType}
                  onChange={(e) => setNotifyType(e.target.value as NotifyChannelType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="bark">Bark（iOS 极简推送）</option>
                  <option value="telegram">Telegram Bot</option>
                  <option value="webhook">通用 Webhook（企业微信 / 钉钉 / 飞书 / Server酱 / n8n）</option>
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-600">
                    {notifyType === 'telegram' ? 'Bot Token' : '推送 Webhook / Bark URL'}
                    {settings?.hasNotifyTarget && !clearNotifyTarget && (
                      <span className="ml-2 text-emerald-600">
                        （已加密保存：{settings.notifyTargetMasked}）
                      </span>
                    )}
                  </label>
                  {settings?.hasNotifyTarget && (
                    <button
                      type="button"
                      onClick={() => setClearNotifyTarget((v) => !v)}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      {clearNotifyTarget ? '取消清除' : '清除已保存地址'}
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  value={notifyTarget}
                  onChange={(e) => {
                    setNotifyTarget(e.target.value);
                    setClearNotifyTarget(false);
                  }}
                  placeholder={
                    settings?.hasNotifyTarget
                      ? '留空则保持当前已保存的地址/Token 不变'
                      : notifyType === 'bark'
                        ? '例如：https://api.day.app/你的Key'
                        : notifyType === 'telegram'
                          ? '例如：123456789:ABCdef...'
                          : '例如：https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {notifyType === 'telegram' && (
                <div className="space-y-1">
                  <label className="text-xs text-slate-600">Telegram Chat ID</label>
                  <input
                    type="text"
                    value={notifyExtra}
                    onChange={(e) => setNotifyExtra(e.target.value)}
                    placeholder="例如：123456789 或 -100xxxxxxxx"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={testingNotify}
                  onClick={handleTestNotify}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  {testingNotify ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <TestTube2 className="w-3.5 h-3.5" />
                  )}
                  发送测试推送（需先点下方保存）
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                <label className="text-sm font-semibold text-slate-800 block">
                  彩票识图引擎优先级
                </label>
                <div className="space-y-2">
                  {OCR_PRIORITY_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition ${
                        ocrPriority === opt.value
                          ? 'border-red-500 bg-red-50/40'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="ocrPriority"
                        value={opt.value}
                        checked={ocrPriority === opt.value}
                        onChange={() => setOcrPriority(opt.value)}
                        className="mt-1 accent-red-600"
                      />
                      <div>
                        <div className="text-sm font-medium text-slate-800">{opt.label}</div>
                        <div className="text-xs text-slate-500">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* 游客每日识图限额 */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">游客（路人）每日拍照识图限额</h4>
                  <p className="text-xs text-slate-500">
                    按访客 IP 每日（北京时间零点重置）限制免费次数；填 0 表示禁止游客使用；管理员登录态始终不限次数
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={guestOcrDailyLimit}
                    onChange={(e) =>
                      setGuestOcrDailyLimit(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))
                    }
                    className="w-20 text-center rounded-lg border border-slate-300 bg-white py-1.5 text-sm font-semibold text-slate-900"
                  />
                  <span>次 / IP / 天</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Cloudflare Workers AI 视觉模型名称
                  </label>
                  <button
                    type="button"
                    disabled={agreeingAi}
                    onClick={handleAgreeWorkersAi}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                  >
                    {agreeingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    一键同意 Meta 模型协议（解决 5016）
                  </button>
                </div>
                <input
                  type="text"
                  value={workersAiModel}
                  onChange={(e) => setWorkersAiModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-800">
                    外部视觉 API（OpenAI 兼容格式）
                  </h4>
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestExternal}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    {testing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <TestTube2 className="w-3.5 h-3.5" />
                    )}
                    测试已保存的连接
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-600">API Base URL</label>
                  <input
                    type="url"
                    value={externalApiBaseUrl}
                    onChange={(e) => setExternalApiBaseUrl(e.target.value)}
                    placeholder="例如：https://dashscope.aliyuncs.com/compatible-mode/v1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-600">模型名称（Model）</label>
                  <input
                    type="text"
                    value={externalApiModel}
                    onChange={(e) => setExternalApiModel(e.target.value)}
                    placeholder="例如：qwen-vl-max / gemini-2.5-flash / gpt-4o-mini"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-600">
                      API Key
                      {settings?.hasExternalApiKey && !clearKey && (
                        <span className="ml-2 text-emerald-600">
                          （已加密保存：{settings.externalApiKeyMasked}）
                        </span>
                      )}
                    </label>
                    {settings?.hasExternalApiKey && (
                      <button
                        type="button"
                        onClick={() => setClearKey((v) => !v)}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        {clearKey ? '取消清除' : '清除已保存 Key'}
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    value={externalApiKey}
                    onChange={(e) => {
                      setExternalApiKey(e.target.value);
                      setClearKey(false);
                    }}
                    placeholder={
                      settings?.hasExternalApiKey
                        ? '留空则保持当前已保存的 API Key 不变'
                        : '请输入外部 API Key（将加密存入 D1）'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>
            </>
          )}

          {authenticated && !loadingSettings && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                退出管理模式
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                保存全部配置
              </button>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
