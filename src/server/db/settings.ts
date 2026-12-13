import type { OcrPriority, PublicSettings, SyncSourcePriority } from '../../shared/types';
import { decryptSecret, encryptSecret, maskApiKey } from '../services/auth';

export const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
export const DEFAULT_CWL_URL =
  'https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&issueCount={count}&issueStart=&issueEnd=&dayStart=&dayEnd=&pageNo=1&pageSize={count}&week=&systemType=PC';
export const DEFAULT_500_URL =
  'https://datachart.500.com/ssq/history/newinc/history.php?limit={count}&sort=0';
export const DEFAULT_SYNC_DAYS = [0, 2, 4]; // 周日、周二、周四
export const DEFAULT_SYNC_TIMES = ['21:30', '22:00', '22:30'];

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

export function sanitizeSyncDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [...DEFAULT_SYNC_DAYS];
  const valid = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    ),
  ).sort((a, b) => a - b);
  return valid;
}

export function sanitizeSyncTimes(times: unknown): string[] {
  if (!Array.isArray(times)) return [...DEFAULT_SYNC_TIMES];
  const valid = Array.from(
    new Set(
      times
        .map((t) => String(t).trim())
        .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
    ),
  ).sort();
  return valid;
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
      updatedAt: '',
    };
  }

  const decryptedKey =
    row.external_api_key_enc && adminSecret
      ? await decryptSecret(row.external_api_key_enc, adminSecret)
      : '';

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
    syncDays: sanitizeSyncDays(parseJsonArray(row.sync_days)),
    syncTimes: sanitizeSyncTimes(parseJsonArray(row.sync_times)),
    syncFetchCount: Number.isInteger(fetchCount) && fetchCount >= 1 && fetchCount <= 100 ? fetchCount : 10,
    lastAutoSyncSlot: row.last_auto_sync_slot || '',
    lastAutoSyncAt: row.last_auto_sync_at || '',
    lastAutoSyncStatus: row.last_auto_sync_status || '',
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
  const syncDays = input.syncDays !== undefined ? sanitizeSyncDays(input.syncDays) : current.syncDays;
  const syncTimes = input.syncTimes !== undefined ? sanitizeSyncTimes(input.syncTimes) : current.syncTimes;
  const rawCount = input.syncFetchCount !== undefined ? Math.round(Number(input.syncFetchCount)) : current.syncFetchCount;
  const syncFetchCount = Number.isFinite(rawCount) ? Math.min(Math.max(rawCount, 1), 100) : 10;

  const encryptedKey = finalKey && adminSecret ? await encryptSecret(finalKey, adminSecret) : '';
  const updatedAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO app_settings (
        id, ocr_priority, workers_ai_model,
        external_api_base_url, external_api_key_enc, external_api_model,
        sync_enabled, sync_source_priority, sync_cwl_url, sync_backup500_url, sync_custom_url,
        sync_days, sync_times, sync_fetch_count,
        last_auto_sync_slot, last_auto_sync_at, last_auto_sync_status, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
