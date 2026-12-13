import { DIGIT_GAME_META } from '../../shared/digits';
import type { DigitDrawRecord, DigitLotteryType } from '../../shared/types';
import { upsertDigitDraws } from '../db/digit-draws';
import type { SyncResult } from './fetcher';

function parseIntSafe(val: string | number | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val) : 0;
  if (!val) return 0;
  const n = Number(String(val).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function normalizeDate(raw: string): string {
  const match = raw.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : raw.trim();
}

function normalizeIssue(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 5 ? `20${digits}` : digits;
}

/**
 * 解析体彩官网 JSON（排列3 gameNo=35 / 排列5 gameNo=350133）
 */
export function parseSportteryDigitJson(
  payload: unknown,
  lotteryType: 'pl3' | 'pl5',
): DigitDrawRecord[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as {
    value?: {
      list?: Array<{
        lotteryDrawNum?: string;
        lotteryDrawResult?: string;
        lotteryDrawTime?: string;
        totalSaleAmount?: string;
      }>;
    };
  };
  const list = data.value?.list;
  if (!Array.isArray(list)) return [];

  const expectedLen = DIGIT_GAME_META[lotteryType].length;
  const now = new Date().toISOString();
  const records: DigitDrawRecord[] = [];

  for (const item of list) {
    const issue = normalizeIssue(item.lotteryDrawNum ?? '');
    const digits = (item.lotteryDrawResult ?? '')
      .trim()
      .split(/\s+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 9);

    if (!issue || digits.length !== expectedLen) continue;

    records.push({
      lotteryType,
      issue,
      drawDate: normalizeDate(item.lotteryDrawTime ?? ''),
      digits,
      sales: parseIntSafe(item.totalSaleAmount),
      source: 'sporttery',
      updatedAt: now,
    });
  }

  return records;
}

/**
 * 解析 500 彩票网 HTML 表格（福彩3D / 排列3 / 排列5 通用）
 */
export function parse500DigitHtmlDraws(
  html: string,
  lotteryType: DigitLotteryType,
): DigitDrawRecord[] {
  const expectedLen = DIGIT_GAME_META[lotteryType].length;
  const cleanedHtml = html.replace(/<!--[\s\S]*?-->/g, '');
  const rowMatches = cleanedHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];

  const now = new Date().toISOString();
  const records: DigitDrawRecord[] = [];

  for (const rowHtml of rowMatches) {
    const cells = Array.from(rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
      m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim(),
    );
    if (cells.length < 5) continue;

    const issue = normalizeIssue(cells[0]);
    if (!issue || issue.length < 7) continue;

    const digits = (cells[1].match(/\d/g) ?? []).map(Number);
    if (digits.length !== expectedLen) continue;

    const dateCell = cells.find((c) => /^\d{4}-\d{2}-\d{2}/.test(c)) ?? '';
    // 销量通常在第 4 列（index 3）
    const sales = parseIntSafe(cells[3]);

    records.push({
      lotteryType,
      issue,
      drawDate: normalizeDate(dateCell),
      digits,
      sales,
      source: '500',
      updatedAt: now,
    });
  }

  return records;
}

async function fetchSportteryDigit(lotteryType: 'pl3' | 'pl5', count: number): Promise<DigitDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const gameNo = lotteryType === 'pl3' ? '35' : '350133';
  const url = `https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=${gameNo}&provinceId=0&pageSize=${safeCount}&isVerify=1&pageNo=1`;

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://static.sporttery.cn/',
      Accept: 'application/json, text/plain, */*',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) throw new Error(`体彩官网(${lotteryType}) HTTP ${res.status}`);
  const json = await res.json();
  const records = parseSportteryDigitJson(json, lotteryType);
  if (records.length === 0) throw new Error(`体彩官网(${lotteryType}) 未解析到有效记录`);
  return records;
}

async function fetch500Digit(lotteryType: DigitLotteryType, count: number): Promise<DigitDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const slug = lotteryType === 'fc3d' ? 'sd' : lotteryType === 'pl3' ? 'pls' : 'plw';
  const url = `https://datachart.500.com/${slug}/history/inc/history.php?limit=${safeCount}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: `https://datachart.500.com/${slug}/history/history.shtml`,
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) throw new Error(`500彩票网(${lotteryType}) HTTP ${res.status}`);
  const html = await res.text();
  const records = parse500DigitHtmlDraws(html, lotteryType);
  if (records.length === 0) throw new Error(`500彩票网(${lotteryType}) 未解析到有效记录`);
  return records;
}

async function fetchCwlFc3d(count: number): Promise<DigitDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = `https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=3d&issueCount=${safeCount}&pageNo=1&pageSize=${safeCount}&systemType=PC`;
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://www.cwl.gov.cn/ygkj/wqkjgg/fc3d/',
      Accept: 'application/json, text/javascript, */*; q=0.01',
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`福彩官网(3D) HTTP ${res.status}`);
  const json = (await res.json()) as {
    result?: Array<{ code?: string; date?: string; red?: string; sales?: string }>;
  };
  const now = new Date().toISOString();
  const records: DigitDrawRecord[] = [];
  for (const item of json.result ?? []) {
    const issue = normalizeIssue(item.code ?? '');
    const digits = (item.red ?? '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 9);
    if (!issue || digits.length !== 3) continue;
    records.push({
      lotteryType: 'fc3d',
      issue,
      drawDate: normalizeDate(item.date ?? ''),
      digits,
      sales: parseIntSafe(item.sales),
      source: 'cwl',
      updatedAt: now,
    });
  }
  if (records.length === 0) throw new Error('福彩官网(3D) 未解析到有效记录');
  return records;
}

export async function syncDigitDrawsToDb(
  db: D1Database,
  lotteryType: DigitLotteryType,
  count = 30,
): Promise<SyncResult> {
  const errors: string[] = [];
  let draws: DigitDrawRecord[] = [];
  let source = '';

  if (lotteryType === 'fc3d') {
    try {
      draws = await fetch500Digit('fc3d', count);
      source = '500';
    } catch (err) {
      errors.push(`500失败: ${err instanceof Error ? err.message : String(err)}`);
      try {
        draws = await fetchCwlFc3d(count);
        source = 'cwl';
      } catch (err2) {
        errors.push(`cwl失败: ${err2 instanceof Error ? err2.message : String(err2)}`);
        throw new Error(errors.join('；'));
      }
    }
  } else {
    try {
      draws = await fetchSportteryDigit(lotteryType, count);
      source = 'sporttery';
    } catch (err) {
      errors.push(`sporttery失败: ${err instanceof Error ? err.message : String(err)}`);
      try {
        draws = await fetch500Digit(lotteryType, count);
        source = '500';
      } catch (err2) {
        errors.push(`500失败: ${err2 instanceof Error ? err2.message : String(err2)}`);
        throw new Error(errors.join('；'));
      }
    }
  }

  const syncedCount = await upsertDigitDraws(db, draws);
  const sorted = [...draws].sort((a, b) => b.issue.localeCompare(a.issue));
  return {
    source,
    syncedCount,
    latestIssue: sorted[0]?.issue ?? '',
    errors,
  };
}
