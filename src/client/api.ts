import type {
  CheckSummary,
  DrawRecord,
  OcrPriority,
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
  return requestJson(`/api/draws?limit=${limit}&offset=${offset}`);
}

export async function fetchLatestDraw(): Promise<{ draw: DrawRecord | null }> {
  return requestJson('/api/draws/latest');
}

export async function checkTickets(issue: string | undefined, entries: TicketEntry[]): Promise<CheckSummary> {
  return requestJson('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ issue, entries }),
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

export async function syncDraws(count = 30): Promise<{
  source: string;
  syncedCount: number;
  latestIssue: string;
  errors: string[];
}> {
  return requestJson('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count }),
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
  return requestJson('/api/ocr', {
    method: 'POST',
    body: formData,
  });
}
