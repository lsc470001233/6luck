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
  DltSyncSourcePriority,
  DltTicketEntry,
  DrawRecord,
  ExtCheckSummary,
  ExtDrawRecord,
  ExtLotteryType,
  ExtOcrResult,
  ExtTicketEntry,
  LotteryType,
  MultiIssueCheckSummary,
  NotifyChannelType,
  OcrPriority,
  OcrQuotaStatus,
  OcrResult,
  PublicSettings,
  SyncSourcePriority,
  TicketEntry,
} from '../shared/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export async function fetchDraws(limit = 50, offset = 0): Promise<{ draws: DrawRecord[]; total: number }> {
  return requestJson(`/api/draws?type=ssq&limit=${limit}&offset=${offset}`);
}

export async function fetchLatestDraw(): Promise<{ draw: DrawRecord | null }> {
  return requestJson('/api/draws/latest?type=ssq');
}

export async function fetchDltDraws(
  limit = 50,
  offset = 0,
): Promise<{ draws: DltDrawRecord[]; total: number }> {
  return requestJson(`/api/draws?type=dlt&limit=${limit}&offset=${offset}`);
}

export async function fetchLatestDltDraw(): Promise<{ draw: DltDrawRecord | null }> {
  return requestJson('/api/draws/latest?type=dlt');
}

export async function fetchDigitDraws(
  lotteryType: DigitLotteryType,
  limit = 50,
  offset = 0,
): Promise<{ draws: DigitDrawRecord[]; total: number }> {
  return requestJson(`/api/draws?type=${lotteryType}&limit=${limit}&offset=${offset}`);
}

export async function fetchLatestDigitDraw(
  lotteryType: DigitLotteryType,
): Promise<{ draw: DigitDrawRecord | null }> {
  return requestJson(`/api/draws/latest?type=${lotteryType}`);
}

export async function checkDigitTickets(
  lotteryType: DigitLotteryType,
  issue: string | undefined,
  entries: DigitTicketEntry[],
): Promise<DigitCheckSummary> {
  return requestJson('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lotteryType, issue, entries }),
  });
}

export async function fetchExtDraws(
  lotteryType: ExtLotteryType,
  limit = 50,
  offset = 0,
): Promise<{ draws: ExtDrawRecord[]; total: number }> {
  return requestJson(`/api/draws?type=${lotteryType}&limit=${limit}&offset=${offset}`);
}

export async function fetchLatestExtDraw(
  lotteryType: ExtLotteryType,
): Promise<{ draw: ExtDrawRecord | null }> {
  return requestJson(`/api/draws/latest?type=${lotteryType}`);
}

export async function checkExtTickets(
  lotteryType: ExtLotteryType,
  issue: string | undefined,
  entries: ExtTicketEntry[],
): Promise<ExtCheckSummary> {
  return requestJson('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lotteryType, issue, entries }),
  });
}

export async function checkMultiIssues(
  lotteryType: LotteryType,
  issues: string[],
  entries: unknown[],
): Promise<MultiIssueCheckSummary> {
  return requestJson('/api/check-multi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lotteryType, issues, entries }),
  });
}

export async function checkTickets(issue: string | undefined, entries: TicketEntry[]): Promise<CheckSummary> {
  return requestJson('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lotteryType: 'ssq', issue, entries }),
  });
}

export async function checkDltTickets(
  issue: string | undefined,
  entries: DltTicketEntry[],
): Promise<DltCheckSummary> {
  return requestJson('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lotteryType: 'dlt', issue, entries }),
  });
}

export async function getAuthStatus(): Promise<{ configured: boolean; authenticated: boolean }> {
  return requestJson('/api/auth/status');
}

export async function loginAdmin(password: string): Promise<{ ok: boolean }> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

export async function logoutAdmin(): Promise<{ ok: boolean }> {
  return requestJson('/api/auth/logout', { method: 'POST' });
}

export async function getSettings(): Promise<{ settings: PublicSettings }> {
  return requestJson('/api/settings');
}

export async function saveSettings(payload: {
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
}): Promise<{ settings: PublicSettings }> {
  return requestJson('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function testExternalApi(): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/settings/test-external', {
    method: 'POST',
    credentials: 'include',
  });
  return (await res.json()) as { ok: boolean; message: string };
}

export async function testNotifyChannel(): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/settings/test-notify', {
    method: 'POST',
    credentials: 'include',
  });
  return (await res.json()) as { ok: boolean; message: string };
}

export async function agreeWorkersAi(): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/settings/agree-workers-ai', {
    method: 'POST',
    credentials: 'include',
  });
  return (await res.json()) as { ok: boolean; message: string };
}

export async function fetchOcrQuota(): Promise<OcrQuotaStatus> {
  return requestJson('/api/ocr/quota');
}

export async function syncDraws(
  count = 30,
  lotteryType: LotteryType = 'ssq',
): Promise<{
  source: string;
  syncedCount: number;
  latestIssue: string;
  errors: string[];
}> {
  return requestJson('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count, lotteryType }),
  });
}

/**
 * 压缩超大手机照片，控制长边 <= 1600px，JPEG 质量 0.85
 */
export async function compressImageFile(file: File): Promise<File> {
  if (file.size <= 1.2 * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], 'ticket.jpg', { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function ocrTicketImage(file: File): Promise<OcrResult> {
  const compressed = await compressImageFile(file);
  const formData = new FormData();
  formData.append('image', compressed);
  formData.append('lotteryType', 'ssq');
  return requestJson('/api/ocr', {
    method: 'POST',
    body: formData,
  });
}

export async function ocrDltTicketImage(file: File): Promise<DltOcrResult> {
  const compressed = await compressImageFile(file);
  const formData = new FormData();
  formData.append('image', compressed);
  formData.append('lotteryType', 'dlt');
  return requestJson('/api/ocr', {
    method: 'POST',
    body: formData,
  });
}

export async function ocrDigitTicketImage(
  file: File,
  lotteryType: DigitLotteryType,
): Promise<DigitOcrResult> {
  const compressed = await compressImageFile(file);
  const formData = new FormData();
  formData.append('image', compressed);
  formData.append('lotteryType', lotteryType);
  return requestJson('/api/ocr', {
    method: 'POST',
    body: formData,
  });
}

export async function ocrExtTicketImage(
  file: File,
  lotteryType: ExtLotteryType,
): Promise<ExtOcrResult> {
  const compressed = await compressImageFile(file);
  const formData = new FormData();
  formData.append('image', compressed);
  formData.append('lotteryType', lotteryType);
  return requestJson('/api/ocr', {
    method: 'POST',
    body: formData,
  });
}
