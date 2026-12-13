import { getDefaultDltFixedPrizes } from '../../shared/dlt';
import type { DltDrawRecord } from '../../shared/types';

interface DltDrawRow {
  issue: string;
  draw_date: string;
  front_balls: string;
  back_balls: string;
  prize1_count: number;
  prize1_amount: number;
  prize1_add_count: number;
  prize1_add_amount: number;
  prize2_count: number;
  prize2_amount: number;
  prize2_add_count: number;
  prize2_add_amount: number;
  fixed_prizes_json: string;
  sales: number;
  pool_money: number;
  source: string;
  updated_at: string;
}

function rowToDltDraw(row: DltDrawRow): DltDrawRecord {
  let frontBalls: number[] = [];
  let backBalls: number[] = [];
  const poolMoney = Number(row.pool_money) || 0;
  let fixedPrizes = getDefaultDltFixedPrizes(poolMoney);

  try {
    frontBalls = JSON.parse(row.front_balls) as number[];
  } catch {
    frontBalls = [];
  }
  try {
    backBalls = JSON.parse(row.back_balls) as number[];
  } catch {
    backBalls = [];
  }
  try {
    const parsed = JSON.parse(row.fixed_prizes_json || '{}') as Partial<Record<3 | 4 | 5 | 6 | 7, number>>;
    fixedPrizes = {
      3: Number(parsed[3]) || fixedPrizes[3],
      4: Number(parsed[4]) || fixedPrizes[4],
      5: Number(parsed[5]) || fixedPrizes[5],
      6: Number(parsed[6]) || fixedPrizes[6],
      7: Number(parsed[7]) || fixedPrizes[7],
    };
  } catch {
    // keep defaults
  }

  return {
    issue: row.issue,
    drawDate: row.draw_date,
    frontBalls,
    backBalls,
    prize1Count: Number(row.prize1_count) || 0,
    prize1Amount: Number(row.prize1_amount) || 0,
    prize1AddCount: Number(row.prize1_add_count) || 0,
    prize1AddAmount: Number(row.prize1_add_amount) || 0,
    prize2Count: Number(row.prize2_count) || 0,
    prize2Amount: Number(row.prize2_amount) || 0,
    prize2AddCount: Number(row.prize2_add_count) || 0,
    prize2AddAmount: Number(row.prize2_add_amount) || 0,
    fixedPrizes,
    sales: Number(row.sales) || 0,
    poolMoney,
    source: row.source,
    updatedAt: row.updated_at,
  };
}

export async function listDltDraws(
  db: D1Database,
  limit = 30,
  offset = 0,
): Promise<{ draws: DltDrawRecord[]; total: number }> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const safeOffset = Math.max(offset, 0);

  const [rowsRes, countRes] = await Promise.all([
    db
      .prepare('SELECT * FROM dlt_draws ORDER BY issue DESC LIMIT ? OFFSET ?')
      .bind(safeLimit, safeOffset)
      .all<DltDrawRow>(),
    db.prepare('SELECT COUNT(*) as total FROM dlt_draws').first<{ total: number }>(),
  ]);

  return {
    draws: (rowsRes.results ?? []).map(rowToDltDraw),
    total: Number(countRes?.total ?? 0),
  };
}

export async function getDltDrawByIssue(db: D1Database, issue: string): Promise<DltDrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM dlt_draws WHERE issue = ?')
    .bind(issue.trim())
    .first<DltDrawRow>();
  return row ? rowToDltDraw(row) : null;
}

export async function getLatestDltDraw(db: D1Database): Promise<DltDrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM dlt_draws ORDER BY issue DESC LIMIT 1')
    .first<DltDrawRow>();
  return row ? rowToDltDraw(row) : null;
}

export async function upsertDltDraws(db: D1Database, draws: DltDrawRecord[]): Promise<number> {
  if (draws.length === 0) return 0;

  const stmt = db.prepare(`
    INSERT INTO dlt_draws (
      issue, draw_date, front_balls, back_balls,
      prize1_count, prize1_amount, prize1_add_count, prize1_add_amount,
      prize2_count, prize2_amount, prize2_add_count, prize2_add_amount,
      fixed_prizes_json, sales, pool_money, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(issue) DO UPDATE SET
      draw_date = excluded.draw_date,
      front_balls = excluded.front_balls,
      back_balls = excluded.back_balls,
      prize1_count = excluded.prize1_count,
      prize1_amount = excluded.prize1_amount,
      prize1_add_count = excluded.prize1_add_count,
      prize1_add_amount = excluded.prize1_add_amount,
      prize2_count = excluded.prize2_count,
      prize2_amount = excluded.prize2_amount,
      prize2_add_count = excluded.prize2_add_count,
      prize2_add_amount = excluded.prize2_add_amount,
      fixed_prizes_json = excluded.fixed_prizes_json,
      sales = excluded.sales,
      pool_money = excluded.pool_money,
      source = excluded.source,
      updated_at = excluded.updated_at
  `);

  const batch = draws.map((d) =>
    stmt.bind(
      d.issue,
      d.drawDate,
      JSON.stringify(d.frontBalls),
      JSON.stringify(d.backBalls),
      d.prize1Count,
      d.prize1Amount,
      d.prize1AddCount,
      d.prize1AddAmount,
      d.prize2Count,
      d.prize2Amount,
      d.prize2AddCount,
      d.prize2AddAmount,
      JSON.stringify(d.fixedPrizes),
      d.sales,
      d.poolMoney,
      d.source,
      d.updatedAt,
    ),
  );

  await db.batch(batch);
  return draws.length;
}
