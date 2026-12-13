import type { DrawRecord } from '../../shared/types';

interface DrawRow {
  issue: string;
  draw_date: string;
  red_balls: string;
  blue_ball: number;
  prize1_count: number;
  prize1_amount: number;
  prize2_count: number;
  prize2_amount: number;
  prize3_count: number;
  sales: number;
  pool_money: number;
  source: string;
  updated_at: string;
}

function rowToDraw(row: DrawRow): DrawRecord {
  let redBalls: number[] = [];
  try {
    redBalls = JSON.parse(row.red_balls) as number[];
  } catch {
    redBalls = [];
  }
  return {
    issue: row.issue,
    drawDate: row.draw_date,
    redBalls,
    blueBall: Number(row.blue_ball),
    prize1Count: Number(row.prize1_count) || 0,
    prize1Amount: Number(row.prize1_amount) || 0,
    prize2Count: Number(row.prize2_count) || 0,
    prize2Amount: Number(row.prize2_amount) || 0,
    prize3Count: Number(row.prize3_count) || 0,
    sales: Number(row.sales) || 0,
    poolMoney: Number(row.pool_money) || 0,
    source: row.source,
    updatedAt: row.updated_at,
  };
}

export async function listDraws(
  db: D1Database,
  limit = 30,
  offset = 0,
): Promise<{ draws: DrawRecord[]; total: number }> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const safeOffset = Math.max(offset, 0);

  const [rowsRes, countRes] = await Promise.all([
    db
      .prepare('SELECT * FROM draws ORDER BY issue DESC LIMIT ? OFFSET ?')
      .bind(safeLimit, safeOffset)
      .all<DrawRow>(),
    db.prepare('SELECT COUNT(*) as total FROM draws').first<{ total: number }>(),
  ]);

  return {
    draws: (rowsRes.results ?? []).map(rowToDraw),
    total: Number(countRes?.total ?? 0),
  };
}

export async function getDrawByIssue(db: D1Database, issue: string): Promise<DrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM draws WHERE issue = ?')
    .bind(issue.trim())
    .first<DrawRow>();
  return row ? rowToDraw(row) : null;
}

export async function getLatestDraw(db: D1Database): Promise<DrawRecord | null> {
  const row = await db
    .prepare('SELECT * FROM draws ORDER BY issue DESC LIMIT 1')
    .first<DrawRow>();
  return row ? rowToDraw(row) : null;
}

export async function upsertDraws(db: D1Database, draws: DrawRecord[]): Promise<number> {
  if (draws.length === 0) return 0;

  const stmt = db.prepare(`
    INSERT INTO draws (
      issue, draw_date, red_balls, blue_ball,
      prize1_count, prize1_amount, prize2_count, prize2_amount,
      prize3_count, sales, pool_money, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(issue) DO UPDATE SET
      draw_date = excluded.draw_date,
      red_balls = excluded.red_balls,
      blue_ball = excluded.blue_ball,
      prize1_count = excluded.prize1_count,
      prize1_amount = excluded.prize1_amount,
      prize2_count = excluded.prize2_count,
      prize2_amount = excluded.prize2_amount,
      prize3_count = excluded.prize3_count,
      sales = excluded.sales,
      pool_money = excluded.pool_money,
      source = excluded.source,
      updated_at = excluded.updated_at
  `);

  const batch = draws.map((d) =>
    stmt.bind(
      d.issue,
      d.drawDate,
      JSON.stringify(d.redBalls),
      d.blueBall,
      d.prize1Count,
      d.prize1Amount,
      d.prize2Count,
      d.prize2Amount,
      d.prize3Count,
      d.sales,
      d.poolMoney,
      d.source,
      d.updatedAt,
    ),
  );

  await db.batch(batch);
  return draws.length;
}
