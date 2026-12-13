import type { DigitDrawRecord, DigitLotteryType } from '../../shared/types';

interface DigitDrawRow {
  lottery_type: string;
  issue: string;
  draw_date: string;
  digits: string;
  sales: number;
  source: string;
  updated_at: string;
}

function rowToDigitDraw(row: DigitDrawRow): DigitDrawRecord {
  let digits: number[] = [];
  try {
    digits = JSON.parse(row.digits) as number[];
  } catch {
    digits = [];
  }
  return {
    lotteryType: row.lottery_type as DigitLotteryType,
    issue: row.issue,
    drawDate: row.draw_date,
    digits,
    sales: Number(row.sales) || 0,
    source: row.source,
    updatedAt: row.updated_at,
  };
}

export async function listDigitDraws(
  db: D1Database,
  lotteryType: DigitLotteryType,
  limit = 30,
  offset = 0,
): Promise<{ draws: DigitDrawRecord[]; total: number }> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const safeOffset = Math.max(offset, 0);

  const [rowsRes, countRes] = await Promise.all([
    db
      .prepare('SELECT * FROM digit_draws WHERE lottery_type = ? ORDER BY issue DESC LIMIT ? OFFSET ?')
      .bind(lotteryType, safeLimit, safeOffset)
      .all<DigitDrawRow>(),
    db
      .prepare('SELECT COUNT(*) as total FROM digit_draws WHERE lottery_type = ?')
      .bind(lotteryType)
      .first<{ total: number }>(),
  ]);

  return {
    draws: (rowsRes.results ?? []).map(rowToDigitDraw),
    total: Number(countRes?.total ?? 0),
  };
}

export async function getDigitDrawByIssue(
  db: D1Database,
  lotteryType: DigitLotteryType,
  issue: string,
): Promise<DigitDrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM digit_draws WHERE lottery_type = ? AND issue = ?')
    .bind(lotteryType, issue.trim())
    .first<DigitDrawRow>();
  return row ? rowToDigitDraw(row) : null;
}

export async function getLatestDigitDraw(
  db: D1Database,
  lotteryType: DigitLotteryType,
): Promise<DigitDrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM digit_draws WHERE lottery_type = ? ORDER BY issue DESC LIMIT 1')
    .bind(lotteryType)
    .first<DigitDrawRow>();
  return row ? rowToDigitDraw(row) : null;
}

export async function upsertDigitDraws(db: D1Database, draws: DigitDrawRecord[]): Promise<number> {
  if (draws.length === 0) return 0;

  const stmt = db.prepare(`
    INSERT INTO digit_draws (
      lottery_type, issue, draw_date, digits, sales, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(lottery_type, issue) DO UPDATE SET
      draw_date = excluded.draw_date,
      digits = excluded.digits,
      sales = excluded.sales,
      source = excluded.source,
      updated_at = excluded.updated_at
  `);

  const batch = draws.map((d) =>
    stmt.bind(
      d.lotteryType,
      d.issue,
      d.drawDate,
      JSON.stringify(d.digits),
      d.sales,
      d.source,
      d.updatedAt,
    ),
  );

  await db.batch(batch);
  return draws.length;
}
