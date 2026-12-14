const encoder = new TextEncoder();

export async function hashClientIp(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`6luck-ip:${ip}`));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown-local';
}

export async function getGuestOcrUsage(
  db: D1Database,
  ipHash: string,
  dayKey: string,
): Promise<number> {
  const row = await db
    .prepare('SELECT used_count FROM ocr_rate_limits WHERE ip_hash = ? AND day_key = ?')
    .bind(ipHash, dayKey)
    .first<{ used_count: number }>();
  return Number(row?.used_count ?? 0);
}

export async function incrementGuestOcrUsage(
  db: D1Database,
  ipHash: string,
  dayKey: string,
): Promise<number> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO ocr_rate_limits (ip_hash, day_key, used_count, updated_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(ip_hash, day_key) DO UPDATE SET
         used_count = used_count + 1,
         updated_at = excluded.updated_at`,
    )
    .bind(ipHash, dayKey, now)
    .run();

  return getGuestOcrUsage(db, ipHash, dayKey);
}
