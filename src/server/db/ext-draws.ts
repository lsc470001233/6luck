import type { ExtDrawRecord, ExtLotteryType } from '../../shared/types';

interface ExtDrawRow {
  lottery_type: string;
  issue: string;
  draw_date: string;
  numbers_json: string;
  prizes_json: string;
  sales: number;
  pool_money: number;
  source: string;
  updated_at: string;
}

function rowToExtDraw(row: ExtDrawRow): ExtDrawRecord {
  let mainNumbers: number[] = [];
  let specialNumber: number | undefined;
  let floatingPrizes: Record<string, number> = {};

  try {
    const parsed = JSON.parse(row.numbers_json) as
      | number[]
      | { main?: number[]; special?: number };
    if (Array.isArray(parsed)) {
      mainNumbers = parsed;
    } else if (parsed && typeof parsed === 'object') {
      mainNumbers = Array.isArray(parsed.main) ? parsed.main : [];
      specialNumber = typeof parsed.special === 'number' ? parsed.special : undefined;
    }
  } catch {
    mainNumbers = [];
  }

  try {
    floatingPrizes = JSON.parse(row.prizes_json || '{}') as Record<string, number>;
  } catch {
    floatingPrizes = {};
  }

  return {
    lotteryType: row.lottery_type as ExtLotteryType,
    issue: row.issue,
    drawDate: row.draw_date,
    mainNumbers,
    specialNumber,
    floatingPrizes,
    sales: Number(row.sales) || 0,
    poolMoney: Number(row.pool_money) || 0,
    source: row.source,
    updatedAt: row.updated_at,
  };
}

export async function listExtDraws(
  db: D1Database,
  lotteryType: ExtLotteryType,
  limit = 30,
  offset = 0,
): Promise<{ draws: ExtDrawRecord[]; total: number }> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const safeOffset = Math.max(offset, 0);

  const [rowsRes, countRes] = await Promise.all([
    db
      .prepare('SELECT * FROM ext_draws WHERE lottery_type = ? ORDER BY issue DESC LIMIT ? OFFSET ?')
      .bind(lotteryType, safeLimit, safeOffset)
      .all<ExtDrawRow>(),
    db
      .prepare('SELECT COUNT(*) as total FROM ext_draws WHERE lottery_type = ?')
      .bind(lotteryType)
      .first<{ total: number }>(),
  ]);

  return {
    draws: (rowsRes.results ?? []).map(rowToExtDraw),
    total: Number(countRes?.total ?? 0),
  };
}

export async function getExtDrawByIssue(
  db: D1Database,
  lotteryType: ExtLotteryType,
  issue: string,
): Promise<ExtDrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM ext_draws WHERE lottery_type = ? AND issue = ?')
    .bind(lotteryType, issue.trim())
    .first<ExtDrawRow>();
  return row ? rowToExtDraw(row) : null;
}

export async function getLatestExtDraw(
  db: D1Database,
  lotteryType: ExtLotteryType,
): Promise<ExtDrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM ext_draws WHERE lottery_type = ? ORDER BY issue DESC LIMIT 1')
    .bind(lotteryType)
    .first<ExtDrawRow>();
  return row ? rowToExtDraw(row) : null;
}

export async function upsertExtDraws(db: D1Database, draws: ExtDrawRecord[]): Promise<number> {
  if (draws.length === 0) return 0;

  const stmt = db.prepare(`
    INSERT INTO ext_draws (
      lottery_type, issue, draw_date, numbers_json, prizes_json, sales, pool_money, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(lottery_type, issue) DO UPDATE SET
      draw_date = excluded.draw_date,
      numbers_json = excluded.numbers_json,
      prizes_json = excluded.prizes_json,
      sales = excluded.sales,
      pool_money = excluded.pool_money,
      source = excluded.source,
      updated_at = excluded.updated_at
  `);

  const batch = draws.map((d) => {
    const numbersJson =
      d.lotteryType === 'qlc'
        ? JSON.stringify({ main: d.mainNumbers, special: d.specialNumber })
        : JSON.stringify(d.mainNumbers);
    return stmt.bind(
      d.lotteryType,
      d.issue,
      d.drawDate,
      numbersJson,
      JSON.stringify(d.floatingPrizes ?? {}),
      d.sales,
      d.poolMoney,
      d.source,
      d.updatedAt,
    );
  });

  await db.batch(batch);
  return draws.length;
}
