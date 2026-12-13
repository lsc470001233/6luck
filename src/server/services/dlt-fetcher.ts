import { getDefaultDltFixedPrizes } from '../../shared/dlt';
import type { DltDrawRecord, DltSyncSourcePriority } from '../../shared/types';
import { upsertDltDraws } from '../db/dlt-draws';
import {
  DEFAULT_DLT_500_URL,
  DEFAULT_DLT_SPORTTERY_URL,
  type InternalSettings,
} from '../db/settings';
import type { SyncResult } from './fetcher';

interface SportteryPrizeLevel {
  prizeLevel?: string;
  stakeCount?: string;
  stakeAmountFormat?: string;
  stakeAmount?: string;
}

interface SportteryItem {
  lotteryDrawNum?: string;
  lotteryDrawResult?: string;
  lotteryDrawTime?: string;
  totalSaleAmount?: string;
  poolBalanceAfterdraw?: string;
  prizeLevelList?: SportteryPrizeLevel[];
}

interface SportteryResponse {
  success?: boolean;
  errorMessage?: string;
  value?: {
    list?: SportteryItem[];
  };
}

function parseIntSafe(val: string | number | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val) : 0;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function normalizeDate(raw: string): string {
  const match = raw.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : raw.trim();
}

function normalizeDltIssue(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 5 ? `20${digits}` : digits;
}

function renderUrlTemplate(template: string, fallback: string, count: number): string {
  const raw = template.trim() || fallback;
  return raw.replace(/\{count\}/g, String(count));
}

export function parseSportteryDltJson(payload: unknown, source = 'sporttery'): DltDrawRecord[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as SportteryResponse;
  const list = data.value?.list;
  if (!Array.isArray(list)) return [];

  const now = new Date().toISOString();
  const records: DltDrawRecord[] = [];

  for (const item of list) {
    const issue = normalizeDltIssue(item.lotteryDrawNum ?? '');
    const nums = (item.lotteryDrawResult ?? '')
      .trim()
      .split(/\s+/)
      .map(Number)
      .filter((n) => Number.isInteger(n));

    if (!issue || nums.length !== 7) continue;

    const frontBalls = nums
      .slice(0, 5)
      .filter((n) => n >= 1 && n <= 35)
      .sort((a, b) => a - b);
    const backBalls = nums
      .slice(5, 7)
      .filter((n) => n >= 1 && n <= 12)
      .sort((a, b) => a - b);

    if (frontBalls.length !== 5 || backBalls.length !== 2) continue;

    const poolMoney = parseIntSafe(item.poolBalanceAfterdraw);
    const fixedPrizes = getDefaultDltFixedPrizes(poolMoney);
    const levels = item.prizeLevelList ?? [];

    const findLevel = (name: string) =>
      levels.find((l) => (l.prizeLevel ?? '').replace(/\s+/g, '') === name);

    const p1 = findLevel('一等奖');
    const p1Add = findLevel('一等奖(追加)');
    const p2 = findLevel('二等奖');
    const p2Add = findLevel('二等奖(追加)');
    const p3 = findLevel('三等奖');
    const p4 = findLevel('四等奖');
    const p5 = findLevel('五等奖');
    const p6 = findLevel('六等奖');
    const p7 = findLevel('七等奖');

    if (p3) fixedPrizes[3] = parseIntSafe(p3.stakeAmountFormat ?? p3.stakeAmount) || fixedPrizes[3];
    if (p4) fixedPrizes[4] = parseIntSafe(p4.stakeAmountFormat ?? p4.stakeAmount) || fixedPrizes[4];
    if (p5) fixedPrizes[5] = parseIntSafe(p5.stakeAmountFormat ?? p5.stakeAmount) || fixedPrizes[5];
    if (p6) fixedPrizes[6] = parseIntSafe(p6.stakeAmountFormat ?? p6.stakeAmount) || fixedPrizes[6];
    if (p7) fixedPrizes[7] = parseIntSafe(p7.stakeAmountFormat ?? p7.stakeAmount) || fixedPrizes[7];

    const prize1Amount = parseIntSafe(p1?.stakeAmountFormat ?? p1?.stakeAmount);
    const prize2Amount = parseIntSafe(p2?.stakeAmountFormat ?? p2?.stakeAmount);

    records.push({
      issue,
      drawDate: normalizeDate(item.lotteryDrawTime ?? ''),
      frontBalls,
      backBalls,
      prize1Count: parseIntSafe(p1?.stakeCount),
      prize1Amount,
      prize1AddCount: parseIntSafe(p1Add?.stakeCount),
      prize1AddAmount:
        parseIntSafe(p1Add?.stakeAmountFormat ?? p1Add?.stakeAmount) ||
        Math.round(prize1Amount * 0.8),
      prize2Count: parseIntSafe(p2?.stakeCount),
      prize2Amount,
      prize2AddCount: parseIntSafe(p2Add?.stakeCount),
      prize2AddAmount:
        parseIntSafe(p2Add?.stakeAmountFormat ?? p2Add?.stakeAmount) ||
        Math.round(prize2Amount * 0.8),
      fixedPrizes,
      sales: parseIntSafe(item.totalSaleAmount),
      poolMoney,
      source,
      updatedAt: now,
    });
  }

  return records;
}

export async function fetchDltFromSporttery(count = 30, urlTemplate = ''): Promise<DltDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = renderUrlTemplate(urlTemplate, DEFAULT_DLT_SPORTTERY_URL, safeCount);

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://static.sporttery.cn/',
      Accept: 'application/json, text/plain, */*',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`体彩官网接口 HTTP ${res.status}`);
  }

  const json = await res.json();
  const records = parseSportteryDltJson(json, 'sporttery');
  if (records.length === 0) {
    throw new Error('体彩官网未解析到有效大乐透开奖记录');
  }
  return records;
}

export function parse500DltHtmlDraws(html: string): DltDrawRecord[] {
  const cleanedHtml = html.replace(/<!--[\s\S]*?-->/g, '');
  const tbodyMatch = cleanedHtml.match(/<tbody[^>]*id=["']tdata["'][^>]*>([\s\S]*?)<\/tbody>/i);
  const body = tbodyMatch ? tbodyMatch[1] : cleanedHtml;
  const rowMatches = body.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];

  const now = new Date().toISOString();
  const records: DltDrawRecord[] = [];

  for (const rowHtml of rowMatches) {
    const cells = Array.from(rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
      m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim(),
    );
    // 500.com 大乐透列序：[0]期号, [1..5]前区, [6..7]后区, [8]奖池, [9]一等奖注数, [10]一等奖奖金, [11]二等奖注数, [12]二等奖奖金, [13]总投注额, [14]开奖日期
    if (cells.length < 15) continue;
    const issue = normalizeDltIssue(cells[0]);
    if (!issue) continue;

    const frontBalls = cells
      .slice(1, 6)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 35)
      .sort((a, b) => a - b);
    const backBalls = cells
      .slice(6, 8)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12)
      .sort((a, b) => a - b);

    if (frontBalls.length !== 5 || backBalls.length !== 2) continue;

    const poolMoney = parseIntSafe(cells[8]);
    const prize1Amount = parseIntSafe(cells[10]);
    const prize2Amount = parseIntSafe(cells[12]);

    records.push({
      issue,
      drawDate: normalizeDate(cells[14] ?? ''),
      frontBalls,
      backBalls,
      prize1Count: parseIntSafe(cells[9]),
      prize1Amount,
      prize1AddCount: 0,
      prize1AddAmount: Math.round(prize1Amount * 0.8),
      prize2Count: parseIntSafe(cells[11]),
      prize2Amount,
      prize2AddCount: 0,
      prize2AddAmount: Math.round(prize2Amount * 0.8),
      fixedPrizes: getDefaultDltFixedPrizes(poolMoney),
      sales: parseIntSafe(cells[13]),
      poolMoney,
      source: '500',
      updatedAt: now,
    });
  }

  return records;
}

export async function fetchDltFrom500(count = 30, urlTemplate = ''): Promise<DltDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = renderUrlTemplate(urlTemplate, DEFAULT_DLT_500_URL, safeCount);

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://datachart.500.com/dlt/history/history.shtml',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`500 彩票网大乐透 HTTP ${res.status}`);
  }

  const html = await res.text();
  const records = parse500DltHtmlDraws(html);
  if (records.length === 0) {
    throw new Error('500 彩票网未解析到有效大乐透开奖记录');
  }
  return records;
}

export function parseCustomDltJson(payload: unknown): DltDrawRecord[] {
  const sportteryParsed = parseSportteryDltJson(payload, 'custom');
  if (sportteryParsed.length > 0) return sportteryParsed;

  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(obj.draws)
      ? obj.draws
      : Array.isArray(obj.data)
        ? obj.data
        : [];

  const now = new Date().toISOString();
  const records: DltDrawRecord[] = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const issue = normalizeDltIssue(String(item.issue ?? item.code ?? ''));
    const rawFronts = item.frontBalls ?? item.front_balls ?? item.fronts;
    const rawBacks = item.backBalls ?? item.back_balls ?? item.backs;

    const frontBalls = (
      Array.isArray(rawFronts)
        ? rawFronts.map(Number)
        : typeof rawFronts === 'string'
          ? rawFronts.split(/[,，\s]+/).map(Number)
          : []
    )
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 35)
      .sort((a, b) => a - b);

    const backBalls = (
      Array.isArray(rawBacks)
        ? rawBacks.map(Number)
        : typeof rawBacks === 'string'
          ? rawBacks.split(/[,，\s]+/).map(Number)
          : []
    )
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12)
      .sort((a, b) => a - b);

    if (!issue || frontBalls.length !== 5 || backBalls.length !== 2) continue;

    const poolMoney = parseIntSafe((item.poolMoney ?? item.pool_money) as number | string | undefined);
    const prize1Amount = parseIntSafe(item.prize1Amount as number | string | undefined);
    const prize2Amount = parseIntSafe(item.prize2Amount as number | string | undefined);

    records.push({
      issue,
      drawDate: normalizeDate(String(item.drawDate ?? item.draw_date ?? item.date ?? '')),
      frontBalls,
      backBalls,
      prize1Count: parseIntSafe(item.prize1Count as number | string | undefined),
      prize1Amount,
      prize1AddCount: parseIntSafe(item.prize1AddCount as number | string | undefined),
      prize1AddAmount:
        parseIntSafe(item.prize1AddAmount as number | string | undefined) ||
        Math.round(prize1Amount * 0.8),
      prize2Count: parseIntSafe(item.prize2Count as number | string | undefined),
      prize2Amount,
      prize2AddCount: parseIntSafe(item.prize2AddCount as number | string | undefined),
      prize2AddAmount:
        parseIntSafe(item.prize2AddAmount as number | string | undefined) ||
        Math.round(prize2Amount * 0.8),
      fixedPrizes: getDefaultDltFixedPrizes(poolMoney),
      sales: parseIntSafe(item.sales as number | string | undefined),
      poolMoney,
      source: 'custom',
      updatedAt: now,
    });
  }

  return records;
}

export async function fetchDltFromCustom(urlTemplate: string, count = 30): Promise<DltDrawRecord[]> {
  if (!urlTemplate.trim()) {
    throw new Error('尚未配置大乐透自定义数据源 URL');
  }
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = urlTemplate.trim().replace(/\{count\}/g, String(safeCount));
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`大乐透自定义数据源 HTTP ${res.status}`);
  const json = await res.json();
  const records = parseCustomDltJson(json);
  if (records.length === 0) throw new Error('大乐透自定义数据源未解析到有效记录');
  return records;
}

export async function syncDltDrawsToDb(
  db: D1Database,
  count = 30,
  config?: Pick<
    InternalSettings,
    'dltSyncSourcePriority' | 'dltSyncSportteryUrl' | 'dltSyncBackup500Url' | 'dltSyncCustomUrl'
  >,
): Promise<SyncResult> {
  const priority: DltSyncSourcePriority = config?.dltSyncSourcePriority ?? 'sporttery_first';
  const sportteryUrl = config?.dltSyncSportteryUrl ?? '';
  const backup500Url = config?.dltSyncBackup500Url ?? '';
  const customUrl = config?.dltSyncCustomUrl ?? '';
  const hasCustom = Boolean(customUrl.trim());

  type SourceKey = 'sporttery' | '500' | 'custom';
  let plan: SourceKey[] = [];

  switch (priority) {
    case '500_first':
      plan = ['500', 'sporttery', ...(hasCustom ? (['custom'] as SourceKey[]) : [])];
      break;
    case 'custom_first':
      plan = [...(hasCustom ? (['custom'] as SourceKey[]) : []), 'sporttery', '500'];
      break;
    case 'sporttery_only':
      plan = ['sporttery'];
      break;
    case '500_only':
      plan = ['500'];
      break;
    case 'custom_only':
      plan = ['custom'];
      break;
    case 'sporttery_first':
    default:
      plan = ['sporttery', '500', ...(hasCustom ? (['custom'] as SourceKey[]) : [])];
      break;
  }

  const errors: string[] = [];
  let draws: DltDrawRecord[] = [];
  let usedSource = '';

  for (const src of plan) {
    try {
      if (src === 'sporttery') {
        draws = await fetchDltFromSporttery(count, sportteryUrl);
      } else if (src === '500') {
        draws = await fetchDltFrom500(count, backup500Url);
      } else {
        draws = await fetchDltFromCustom(customUrl, count);
      }
      usedSource = src;
      break;
    } catch (err) {
      errors.push(`${src} 拉取失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!usedSource || draws.length === 0) {
    throw new Error(errors.join('；') || '所有大乐透数据源均拉取失败');
  }

  const syncedCount = await upsertDltDraws(db, draws);
  const sorted = [...draws].sort((a, b) => b.issue.localeCompare(a.issue));

  return {
    source: usedSource,
    syncedCount,
    latestIssue: sorted[0]?.issue ?? '',
    errors,
  };
}
