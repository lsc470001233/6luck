import type {
  DltSyncSourcePriority,
  NotifyChannelType,
  OcrPriority,
  PublicSettings,
  SyncSourcePriority,
} from '../../shared/types';
import { decryptSecret, encryptSecret, maskApiKey } from '../services/auth';

export const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
export const DEFAULT_CWL_URL =
  'https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&issueCount={count}&issueStart=&issueEnd=&dayStart=&dayEnd=&pageNo=1&pageSize={count}&week=&systemType=PC';
export const DEFAULT_500_URL =
  'https://datachart.500.com/ssq/history/newinc/history.php?limit={count}&sort=0';
export const DEFAULT_SYNC_DAYS = [0, 2, 4]; // 双色球：周日、周二、周四
export const DEFAULT_SYNC_TIMES = ['21:30', '22:00', '22:30'];

export const DEFAULT_DLT_SPORTTERY_URL =
  'https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=85&provinceId=0&pageSize={count}&isVerify=1&pageNo=1';
export const DEFAULT_DLT_500_URL =
  'https://datachart.500.com/dlt/history/newinc/history.php?limit={count}&sort=0';
export const DEFAULT_DLT_SYNC_DAYS = [1, 3, 6]; // 大乐透：周一、周三、周六
export const DEFAULT_DLT_SYNC_TIMES = ['21:45', '22:15', '22:45'];
export const DEFAULT_DIGIT_SYNC_TIMES = ['21:35', '22:05']; // 每日数字彩：每天拉取

export interface InternalSettings {
  ocrPriority: OcrPriority;
  workersAiModel: string;
  externalApiBaseUrl: string;
  externalApiKey: string;
  externalApiModel: string;
  syncEnabled: boolean;
  syncSourcePriority: SyncSourcePriority;
  syncCwlUrl: string;
  syncBackup500Url: string;
  syncCustomUrl: string;
  syncDays: number[];
  syncTimes: string[];
  syncFetchCount: number;
  lastAutoSyncSlot: string;
  lastAutoSyncAt: string;
  lastAutoSyncStatus: string;
  dltSyncEnabled: boolean;
  dltSyncSourcePriority: DltSyncSourcePriority;
  dltSyncSportteryUrl: string;
  dltSyncBackup500Url: string;
  dltSyncCustomUrl: string;
  dltSyncDays: number[];
  dltSyncTimes: string[];
  dltLastAutoSyncSlot: string;
  dltLastAutoSyncAt: string;
  dltLastAutoSyncStatus: string;
  digitSyncEnabled: boolean;
  digitSyncTimes: string[];
  digitLastAutoSyncSlot: string;
  digitLastAutoSyncAt: string;
  digitLastAutoSyncStatus: string;
  notifyEnabled: boolean;
  notifyType: NotifyChannelType;
  notifyTarget: string;
  notifyExtra: string;
  notifyLastIssues: Record<string, string>;
  guestOcrDailyLimit: number;
  updatedAt: string;
}

interface SettingsRow {
  id: number;
  ocr_priority: string;
  workers_ai_model: string;
  external_api_base_url: string;
  external_api_key_enc: string;
  external_api_model: string;
  sync_enabled?: number;
  sync_source_priority?: string;
  sync_cwl_url?: string;
  sync_backup500_url?: string;
  sync_custom_url?: string;
  sync_days?: string;
  sync_times?: string;
  sync_fetch_count?: number;
  last_auto_sync_slot?: string;
  last_auto_sync_at?: string;
  last_auto_sync_status?: string;
  dlt_sync_enabled?: number;
  dlt_sync_source_priority?: string;
  dlt_sync_sporttery_url?: string;
  dlt_sync_backup500_url?: string;
  dlt_sync_custom_url?: string;
  dlt_sync_days?: string;
  dlt_sync_times?: string;
  dlt_last_auto_sync_slot?: string;
  dlt_last_auto_sync_at?: string;
  dlt_last_auto_sync_status?: string;
  digit_sync_enabled?: number;
  digit_sync_times?: string;
  digit_last_auto_sync_slot?: string;
  digit_last_auto_sync_at?: string;
  digit_last_auto_sync_status?: string;
  notify_enabled?: number;
  notify_type?: string;
  notify_target_enc?: string;
  notify_extra?: string;
  notify_last_issues_json?: string;
  guest_ocr_daily_limit?: number;
  updated_at: string;
}

const VALID_OCR_PRIORITIES: OcrPriority[] = [
  'workers_ai_first',
  'external_first',
  'workers_ai_only',
  'external_only',
];

const VALID_SYNC_PRIORITIES: SyncSourcePriority[] = [
  'cwl_first',
  '500_first',
  'custom_first',
  'cwl_only',
  '500_only',
  'custom_only',
];

const VALID_DLT_SYNC_PRIORITIES: DltSyncSourcePriority[] = [
  'sporttery_first',
  '500_first',
  'custom_first',
  'sporttery_only',
  '500_only',
  'custom_only',
];

const VALID_NOTIFY_TYPES: NotifyChannelType[] = ['bark', 'telegram', 'webhook'];

function sanitizeNotifyType(value: string | undefined): NotifyChannelType {
  if (value && VALID_NOTIFY_TYPES.includes(value as NotifyChannelType)) {
    return value as NotifyChannelType;
  }
  return 'bark';
}

function sanitizeOcrPriority(value: string | undefined): OcrPriority {
  if (value && VALID_OCR_PRIORITIES.includes(value as OcrPriority)) {
    return value as OcrPriority;
  }
  return 'workers_ai_first';
}

function sanitizeSyncPriority(value: string | undefined): SyncSourcePriority {
  if (value && VALID_SYNC_PRIORITIES.includes(value as SyncSourcePriority)) {
    return value as SyncSourcePriority;
  }
  return 'cwl_first';
}

function sanitizeDltSyncPriority(value: string | undefined): DltSyncSourcePriority {
  if (value && VALID_DLT_SYNC_PRIORITIES.includes(value as DltSyncSourcePriority)) {
    return value as DltSyncSourcePriority;
  }
  return 'sporttery_first';
}

export function sanitizeSyncDays(days: unknown, fallback = DEFAULT_SYNC_DAYS): number[] {
  if (!Array.isArray(days)) return [...fallback];
  return Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    ),
  ).sort((a, b) => a - b);
}

export function sanitizeSyncTimes(times: unknown, fallback = DEFAULT_SYNC_TIMES): string[] {
  if (!Array.isArray(times)) return [...fallback];
  return Array.from(
    new Set(
      times
        .map((t) => String(t).trim())
        .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
    ),
  ).sort();
}

function parseJsonArray(raw: string | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export async function getInternalSettings(
  db: D1Database,
  adminSecret: string,
): Promise<InternalSettings> {
  const row = await db
    .prepare('SELECT * FROM app_settings WHERE id = 1')
    .first<SettingsRow>();

  if (!row) {
    return {
      ocrPriority: 'workers_ai_first',
      workersAiModel: DEFAULT_WORKERS_AI_MODEL,
      externalApiBaseUrl: '',
      externalApiKey: '',
      externalApiModel: '',
      syncEnabled: true,
      syncSourcePriority: 'cwl_first',
      syncCwlUrl: '',
      syncBackup500Url: '',
      syncCustomUrl: '',
      syncDays: [...DEFAULT_SYNC_DAYS],
      syncTimes: [...DEFAULT_SYNC_TIMES],
      syncFetchCount: 10,
      lastAutoSyncSlot: '',
      lastAutoSyncAt: '',
      lastAutoSyncStatus: '',
      dltSyncEnabled: true,
      dltSyncSourcePriority: 'sporttery_first',
      dltSyncSportteryUrl: '',
      dltSyncBackup500Url: '',
      dltSyncCustomUrl: '',
      dltSyncDays: [...DEFAULT_DLT_SYNC_DAYS],
      dltSyncTimes: [...DEFAULT_DLT_SYNC_TIMES],
      dltLastAutoSyncSlot: '',
      dltLastAutoSyncAt: '',
      dltLastAutoSyncStatus: '',
      digitSyncEnabled: true,
      digitSyncTimes: [...DEFAULT_DIGIT_SYNC_TIMES],
      digitLastAutoSyncSlot: '',
      digitLastAutoSyncAt: '',
      digitLastAutoSyncStatus: '',
      notifyEnabled: false,
      notifyType: 'bark',
      notifyTarget: '',
      notifyExtra: '',
      notifyLastIssues: {},
      guestOcrDailyLimit: 3,
      updatedAt: '',
    };
  }

  const decryptedKey =
    row.external_api_key_enc && adminSecret
      ? await decryptSecret(row.external_api_key_enc, adminSecret)
      : '';
  const decryptedNotifyTarget =
    row.notify_target_enc && adminSecret
      ? await decryptSecret(row.notify_target_enc, adminSecret)
      : '';
  let notifyLastIssues: Record<string, string> = {};
  try {
    notifyLastIssues = JSON.parse(row.notify_last_issues_json || '{}') as Record<string, string>;
  } catch {
    notifyLastIssues = {};
  }

  const fetchCount = Number(row.sync_fetch_count ?? 10);

  return {
    ocrPriority: sanitizeOcrPriority(row.ocr_priority),
    workersAiModel: row.workers_ai_model || DEFAULT_WORKERS_AI_MODEL,
    externalApiBaseUrl: row.external_api_base_url || '',
    externalApiKey: decryptedKey,
    externalApiModel: row.external_api_model || '',
    syncEnabled: row.sync_enabled === undefined ? true : Boolean(row.sync_enabled),
    syncSourcePriority: sanitizeSyncPriority(row.sync_source_priority),
    syncCwlUrl: row.sync_cwl_url || '',
    syncBackup500Url: row.sync_backup500_url || '',
    syncCustomUrl: row.sync_custom_url || '',
    syncDays: sanitizeSyncDays(parseJsonArray(row.sync_days), DEFAULT_SYNC_DAYS),
    syncTimes: sanitizeSyncTimes(parseJsonArray(row.sync_times), DEFAULT_SYNC_TIMES),
    syncFetchCount: Number.isInteger(fetchCount) && fetchCount >= 1 && fetchCount <= 100 ? fetchCount : 10,
    lastAutoSyncSlot: row.last_auto_sync_slot || '',
    lastAutoSyncAt: row.last_auto_sync_at || '',
    lastAutoSyncStatus: row.last_auto_sync_status || '',
    dltSyncEnabled: row.dlt_sync_enabled === undefined ? true : Boolean(row.dlt_sync_enabled),
    dltSyncSourcePriority: sanitizeDltSyncPriority(row.dlt_sync_source_priority),
    dltSyncSportteryUrl: row.dlt_sync_sporttery_url || '',
    dltSyncBackup500Url: row.dlt_sync_backup500_url || '',
    dltSyncCustomUrl: row.dlt_sync_custom_url || '',
    dltSyncDays: sanitizeSyncDays(parseJsonArray(row.dlt_sync_days), DEFAULT_DLT_SYNC_DAYS),
    dltSyncTimes: sanitizeSyncTimes(parseJsonArray(row.dlt_sync_times), DEFAULT_DLT_SYNC_TIMES),
    dltLastAutoSyncSlot: row.dlt_last_auto_sync_slot || '',
    dltLastAutoSyncAt: row.dlt_last_auto_sync_at || '',
    dltLastAutoSyncStatus: row.dlt_last_auto_sync_status || '',
    digitSyncEnabled: row.digit_sync_enabled === undefined ? true : Boolean(row.digit_sync_enabled),
    digitSyncTimes: sanitizeSyncTimes(parseJsonArray(row.digit_sync_times), DEFAULT_DIGIT_SYNC_TIMES),
    digitLastAutoSyncSlot: row.digit_last_auto_sync_slot || '',
    digitLastAutoSyncAt: row.digit_last_auto_sync_at || '',
    digitLastAutoSyncStatus: row.digit_last_auto_sync_status || '',
    notifyEnabled: Boolean(row.notify_enabled),
    notifyType: sanitizeNotifyType(row.notify_type),
    notifyTarget: decryptedNotifyTarget,
    notifyExtra: row.notify_extra || '',
    notifyLastIssues,
    guestOcrDailyLimit:
      row.guest_ocr_daily_limit === undefined || row.guest_ocr_daily_limit === null
        ? 3
        : Math.max(0, Math.min(1000, Math.round(Number(row.guest_ocr_daily_limit)))),
    updatedAt: row.updated_at || '',
  };
}

export async function getPublicSettings(
  db: D1Database,
  adminSecret: string,
): Promise<PublicSettings> {
  const s = await getInternalSettings(db, adminSecret);
  return {
    ocrPriority: s.ocrPriority,
    workersAiModel: s.workersAiModel,
    externalApiBaseUrl: s.externalApiBaseUrl,
    externalApiModel: s.externalApiModel,
    hasExternalApiKey: Boolean(s.externalApiKey),
    externalApiKeyMasked: maskApiKey(s.externalApiKey),
    syncEnabled: s.syncEnabled,
    syncSourcePriority: s.syncSourcePriority,
    syncCwlUrl: s.syncCwlUrl,
    syncBackup500Url: s.syncBackup500Url,
    syncCustomUrl: s.syncCustomUrl,
    syncDays: s.syncDays,
    syncTimes: s.syncTimes,
    syncFetchCount: s.syncFetchCount,
    lastAutoSyncAt: s.lastAutoSyncAt,
    lastAutoSyncStatus: s.lastAutoSyncStatus,
    dltSyncEnabled: s.dltSyncEnabled,
    dltSyncSourcePriority: s.dltSyncSourcePriority,
    dltSyncSportteryUrl: s.dltSyncSportteryUrl,
    dltSyncBackup500Url: s.dltSyncBackup500Url,
    dltSyncCustomUrl: s.dltSyncCustomUrl,
    dltSyncDays: s.dltSyncDays,
    dltSyncTimes: s.dltSyncTimes,
    dltLastAutoSyncAt: s.dltLastAutoSyncAt,
    dltLastAutoSyncStatus: s.dltLastAutoSyncStatus,
    digitSyncEnabled: s.digitSyncEnabled,
    digitSyncTimes: s.digitSyncTimes,
    digitLastAutoSyncAt: s.digitLastAutoSyncAt,
    digitLastAutoSyncStatus: s.digitLastAutoSyncStatus,
    notifyEnabled: s.notifyEnabled,
    notifyType: s.notifyType,
    hasNotifyTarget: Boolean(s.notifyTarget),
    notifyTargetMasked: maskApiKey(s.notifyTarget),
    notifyExtra: s.notifyExtra,
    guestOcrDailyLimit: s.guestOcrDailyLimit,
    updatedAt: s.updatedAt,
  };
}

export interface UpdateSettingsInput {
  ocrPriority?: OcrPriority;
  workersAiModel?: string;
  externalApiBaseUrl?: string;
  externalApiKey?: string;
  clearExternalApiKey?: boolean;
  externalApiModel?: string;
  syncEnabled?: boolean;
  syncSourcePriority?: SyncSourcePriority;
  syncCwlUrl?: string;
  syncBackup500Url?: string;
  syncCustomUrl?: string;
  syncDays?: number[];
  syncTimes?: string[];
  syncFetchCount?: number;
  dltSyncEnabled?: boolean;
  dltSyncSourcePriority?: DltSyncSourcePriority;
  dltSyncSportteryUrl?: string;
  dltSyncBackup500Url?: string;
  dltSyncCustomUrl?: string;
  dltSyncDays?: number[];
  dltSyncTimes?: string[];
  digitSyncEnabled?: boolean;
  digitSyncTimes?: string[];
  notifyEnabled?: boolean;
  notifyType?: NotifyChannelType;
  notifyTarget?: string;
  clearNotifyTarget?: boolean;
  notifyExtra?: string;
  guestOcrDailyLimit?: number;
}

export async function updateSettings(
  db: D1Database,
  adminSecret: string,
  input: UpdateSettingsInput,
): Promise<PublicSettings> {
  const current = await getInternalSettings(db, adminSecret);

  const ocrPriority = sanitizeOcrPriority(input.ocrPriority ?? current.ocrPriority);
  const workersAiModel = (input.workersAiModel ?? current.workersAiModel).trim() || DEFAULT_WORKERS_AI_MODEL;
  const externalApiBaseUrl = (input.externalApiBaseUrl ?? current.externalApiBaseUrl)
    .trim()
    .replace(/\/+$/, '');
  const externalApiModel = (input.externalApiModel ?? current.externalApiModel).trim();

  let finalKey = current.externalApiKey;
  if (input.clearExternalApiKey) {
    finalKey = '';
  } else if (typeof input.externalApiKey === 'string' && input.externalApiKey.trim() !== '') {
    finalKey = input.externalApiKey.trim();
  }

  const syncEnabled = typeof input.syncEnabled === 'boolean' ? input.syncEnabled : current.syncEnabled;
  const syncSourcePriority = sanitizeSyncPriority(input.syncSourcePriority ?? current.syncSourcePriority);
  const syncCwlUrl = (input.syncCwlUrl ?? current.syncCwlUrl).trim();
  const syncBackup500Url = (input.syncBackup500Url ?? current.syncBackup500Url).trim();
  const syncCustomUrl = (input.syncCustomUrl ?? current.syncCustomUrl).trim();
  const syncDays = input.syncDays !== undefined ? sanitizeSyncDays(input.syncDays, DEFAULT_SYNC_DAYS) : current.syncDays;
  const syncTimes = input.syncTimes !== undefined ? sanitizeSyncTimes(input.syncTimes, DEFAULT_SYNC_TIMES) : current.syncTimes;
  const rawCount = input.syncFetchCount !== undefined ? Math.round(Number(input.syncFetchCount)) : current.syncFetchCount;
  const syncFetchCount = Number.isFinite(rawCount) ? Math.min(Math.max(rawCount, 1), 100) : 10;

  const dltSyncEnabled = typeof input.dltSyncEnabled === 'boolean' ? input.dltSyncEnabled : current.dltSyncEnabled;
  const dltSyncSourcePriority = sanitizeDltSyncPriority(input.dltSyncSourcePriority ?? current.dltSyncSourcePriority);
  const dltSyncSportteryUrl = (input.dltSyncSportteryUrl ?? current.dltSyncSportteryUrl).trim();
  const dltSyncBackup500Url = (input.dltSyncBackup500Url ?? current.dltSyncBackup500Url).trim();
  const dltSyncCustomUrl = (input.dltSyncCustomUrl ?? current.dltSyncCustomUrl).trim();
  const dltSyncDays = input.dltSyncDays !== undefined ? sanitizeSyncDays(input.dltSyncDays, DEFAULT_DLT_SYNC_DAYS) : current.dltSyncDays;
  const dltSyncTimes = input.dltSyncTimes !== undefined ? sanitizeSyncTimes(input.dltSyncTimes, DEFAULT_DLT_SYNC_TIMES) : current.dltSyncTimes;
  const digitSyncEnabled = typeof input.digitSyncEnabled === 'boolean' ? input.digitSyncEnabled : current.digitSyncEnabled;
  const digitSyncTimes = input.digitSyncTimes !== undefined ? sanitizeSyncTimes(input.digitSyncTimes, DEFAULT_DIGIT_SYNC_TIMES) : current.digitSyncTimes;

  const notifyEnabled = typeof input.notifyEnabled === 'boolean' ? input.notifyEnabled : current.notifyEnabled;
  const notifyType = sanitizeNotifyType(input.notifyType ?? current.notifyType);
  const notifyExtra = (input.notifyExtra ?? current.notifyExtra).trim();
  const rawGuestLimit =
    input.guestOcrDailyLimit !== undefined
      ? Math.round(Number(input.guestOcrDailyLimit))
      : current.guestOcrDailyLimit;
  const guestOcrDailyLimit = Number.isFinite(rawGuestLimit)
    ? Math.max(0, Math.min(1000, rawGuestLimit))
    : 3;

  let finalNotifyTarget = current.notifyTarget;
  if (input.clearNotifyTarget) {
    finalNotifyTarget = '';
  } else if (typeof input.notifyTarget === 'string' && input.notifyTarget.trim() !== '') {
    finalNotifyTarget = input.notifyTarget.trim();
  }

  const encryptedKey = finalKey && adminSecret ? await encryptSecret(finalKey, adminSecret) : '';
  const encryptedNotifyTarget =
    finalNotifyTarget && adminSecret ? await encryptSecret(finalNotifyTarget, adminSecret) : '';
  const updatedAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO app_settings (
        id, ocr_priority, workers_ai_model,
        external_api_base_url, external_api_key_enc, external_api_model,
        sync_enabled, sync_source_priority, sync_cwl_url, sync_backup500_url, sync_custom_url,
        sync_days, sync_times, sync_fetch_count,
        last_auto_sync_slot, last_auto_sync_at, last_auto_sync_status,
        dlt_sync_enabled, dlt_sync_source_priority, dlt_sync_sporttery_url, dlt_sync_backup500_url, dlt_sync_custom_url,
        dlt_sync_days, dlt_sync_times,
        dlt_last_auto_sync_slot, dlt_last_auto_sync_at, dlt_last_auto_sync_status,
        digit_sync_enabled, digit_sync_times,
        digit_last_auto_sync_slot, digit_last_auto_sync_at, digit_last_auto_sync_status,
        notify_enabled, notify_type, notify_target_enc, notify_extra, notify_last_issues_json,
        guest_ocr_daily_limit, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        ocr_priority = excluded.ocr_priority,
        workers_ai_model = excluded.workers_ai_model,
        external_api_base_url = excluded.external_api_base_url,
        external_api_key_enc = excluded.external_api_key_enc,
        external_api_model = excluded.external_api_model,
        sync_enabled = excluded.sync_enabled,
        sync_source_priority = excluded.sync_source_priority,
        sync_cwl_url = excluded.sync_cwl_url,
        sync_backup500_url = excluded.sync_backup500_url,
        sync_custom_url = excluded.sync_custom_url,
        sync_days = excluded.sync_days,
        sync_times = excluded.sync_times,
        sync_fetch_count = excluded.sync_fetch_count,
        dlt_sync_enabled = excluded.dlt_sync_enabled,
        dlt_sync_source_priority = excluded.dlt_sync_source_priority,
        dlt_sync_sporttery_url = excluded.dlt_sync_sporttery_url,
        dlt_sync_backup500_url = excluded.dlt_sync_backup500_url,
        dlt_sync_custom_url = excluded.dlt_sync_custom_url,
        dlt_sync_days = excluded.dlt_sync_days,
        dlt_sync_times = excluded.dlt_sync_times,
        digit_sync_enabled = excluded.digit_sync_enabled,
        digit_sync_times = excluded.digit_sync_times,
        notify_enabled = excluded.notify_enabled,
        notify_type = excluded.notify_type,
        notify_target_enc = excluded.notify_target_enc,
        notify_extra = excluded.notify_extra,
        guest_ocr_daily_limit = excluded.guest_ocr_daily_limit,
        updated_at = excluded.updated_at`,
    )
    .bind(
      ocrPriority,
      workersAiModel,
      externalApiBaseUrl,
      encryptedKey,
      externalApiModel,
      syncEnabled ? 1 : 0,
      syncSourcePriority,
      syncCwlUrl,
      syncBackup500Url,
      syncCustomUrl,
      JSON.stringify(syncDays),
      JSON.stringify(syncTimes),
      syncFetchCount,
      current.lastAutoSyncSlot,
      current.lastAutoSyncAt,
      current.lastAutoSyncStatus,
      dltSyncEnabled ? 1 : 0,
      dltSyncSourcePriority,
      dltSyncSportteryUrl,
      dltSyncBackup500Url,
      dltSyncCustomUrl,
      JSON.stringify(dltSyncDays),
      JSON.stringify(dltSyncTimes),
      current.dltLastAutoSyncSlot,
      current.dltLastAutoSyncAt,
      current.dltLastAutoSyncStatus,
      digitSyncEnabled ? 1 : 0,
      JSON.stringify(digitSyncTimes),
      current.digitLastAutoSyncSlot,
      current.digitLastAutoSyncAt,
      current.digitLastAutoSyncStatus,
      notifyEnabled ? 1 : 0,
      notifyType,
      encryptedNotifyTarget,
      notifyExtra,
      JSON.stringify(current.notifyLastIssues),
      guestOcrDailyLimit,
      updatedAt,
    )
    .run();

  return {
    ocrPriority,
    workersAiModel,
    externalApiBaseUrl,
    externalApiModel,
    hasExternalApiKey: Boolean(finalKey),
    externalApiKeyMasked: maskApiKey(finalKey),
    syncEnabled,
    syncSourcePriority,
    syncCwlUrl,
    syncBackup500Url,
    syncCustomUrl,
    syncDays,
    syncTimes,
    syncFetchCount,
    lastAutoSyncAt: current.lastAutoSyncAt,
    lastAutoSyncStatus: current.lastAutoSyncStatus,
    dltSyncEnabled,
    dltSyncSourcePriority,
    dltSyncSportteryUrl,
    dltSyncBackup500Url,
    dltSyncCustomUrl,
    dltSyncDays,
    dltSyncTimes,
    dltLastAutoSyncAt: current.dltLastAutoSyncAt,
    dltLastAutoSyncStatus: current.dltLastAutoSyncStatus,
    digitSyncEnabled,
    digitSyncTimes,
    digitLastAutoSyncAt: current.digitLastAutoSyncAt,
    digitLastAutoSyncStatus: current.digitLastAutoSyncStatus,
    notifyEnabled,
    notifyType,
    hasNotifyTarget: Boolean(finalNotifyTarget),
    notifyTargetMasked: maskApiKey(finalNotifyTarget),
    notifyExtra,
    guestOcrDailyLimit,
    updatedAt,
  };
}

export async function recordAutoSyncResult(
  db: D1Database,
  slotKey: string,
  status: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_settings (id, last_auto_sync_slot, last_auto_sync_at, last_auto_sync_status, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         last_auto_sync_slot = excluded.last_auto_sync_slot,
         last_auto_sync_at = excluded.last_auto_sync_at,
         last_auto_sync_status = excluded.last_auto_sync_status`,
    )
    .bind(slotKey, now, status, now)
    .run();
}

export async function recordDltAutoSyncResult(
  db: D1Database,
  slotKey: string,
  status: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_settings (id, dlt_last_auto_sync_slot, dlt_last_auto_sync_at, dlt_last_auto_sync_status, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         dlt_last_auto_sync_slot = excluded.dlt_last_auto_sync_slot,
         dlt_last_auto_sync_at = excluded.dlt_last_auto_sync_at,
         dlt_last_auto_sync_status = excluded.dlt_last_auto_sync_status`,
    )
    .bind(slotKey, now, status, now)
    .run();
}

export async function recordDigitAutoSyncResult(
  db: D1Database,
  slotKey: string,
  status: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_settings (id, digit_last_auto_sync_slot, digit_last_auto_sync_at, digit_last_auto_sync_status, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         digit_last_auto_sync_slot = excluded.digit_last_auto_sync_slot,
         digit_last_auto_sync_at = excluded.digit_last_auto_sync_at,
         digit_last_auto_sync_status = excluded.digit_last_auto_sync_status`,
    )
    .bind(slotKey, now, status, now)
    .run();
}

export async function recordNotifyLastIssues(
  db: D1Database,
  lastIssues: Record<string, string>,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_settings (id, notify_last_issues_json, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         notify_last_issues_json = excluded.notify_last_issues_json`,
    )
    .bind(JSON.stringify(lastIssues), now)
    .run();
}
