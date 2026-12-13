import type { DrawRecord, SyncSourcePriority } from '../../shared/types';
import { upsertDraws } from '../db/draws';
import { DEFAULT_500_URL, DEFAULT_CWL_URL, type InternalSettings } from '../db/settings';

interface CwlPrizeGrade {
  type: number;
  typenum: string;
  typemoney: string;
}

interface CwlResultItem {
  code: string;
  date: string;
  red: string;
  blue: string;
  sales: string;
  poolmoney: string;
  prizegrades?: CwlPrizeGrade[];
}

interface CwlApiResponse {
  state?: number;
  message?: string;
  result?: CwlResultItem[];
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

function renderUrlTemplate(template: string, fallback: string, count: number): string {
  const raw = template.trim() || fallback;
  return raw.replace(/\{count\}/g, String(count));
}

function parseCwlItems(items: CwlResultItem[], source: string): DrawRecord[] {
  const now = new Date().toISOString();
  const records: DrawRecord[] = [];

  for (const item of items) {
    const redBalls = (item.red ?? '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 33)
      .sort((a, b) => a - b);
    const blueBall = Number((item.blue ?? '').trim());

    if (!item.code || redBalls.length !== 6 || !Number.isInteger(blueBall) || blueBall < 1 || blueBall > 16) {
      continue;
    }

    const grade1 = item.prizegrades?.find((g) => g.type === 1);
    const grade2 = item.prizegrades?.find((g) => g.type === 2);
    const grade3 = item.prizegrades?.find((g) => g.type === 3);

    records.push({
      issue: String(item.code).trim(),
      drawDate: normalizeDate(item.date ?? ''),
      redBalls,
      blueBall,
      prize1Count: parseIntSafe(grade1?.typenum),
      prize1Amount: parseIntSafe(grade1?.typemoney),
      prize2Count: parseIntSafe(grade2?.typenum),
      prize2Amount: parseIntSafe(grade2?.typemoney),
      prize3Count: parseIntSafe(grade3?.typenum),
      sales: parseIntSafe(item.sales),
      poolMoney: parseIntSafe(item.poolmoney),
      source,
      updatedAt: now,
    });
  }

  return records;
}

/**
 * 数据源 1：中国福利彩票官网公开开奖接口（支持自定义 URL/反代）
 */
export async function fetchFromCwl(count = 30, urlTemplate = ''): Promise<DrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = renderUrlTemplate(urlTemplate, DEFAULT_CWL_URL, safeCount);

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/',
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'Accept-Language': 'zh-CN,zh;q=0.9',
      'X-Requested-With': 'XMLHttpRequest',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`福彩官网接口 HTTP ${res.status}`);
  }

  const json = (await res.json()) as CwlApiResponse;
  if (!Array.isArray(json.result) || json.result.length === 0) {
    throw new Error(`福彩官网返回空数据: ${json.message ?? 'unknown'}`);
  }

  const records = parseCwlItems(json.result, 'cwl');
  if (records.length === 0) {
    throw new Error('福彩官网未解析到有效开奖记录');
  }
  return records;
}

export function parse500HtmlDraws(html: string): DrawRecord[] {
  const cleanedHtml = html.replace(/<!--[\s\S]*?-->/g, '');
  const tbodyMatch = cleanedHtml.match(/<tbody[^>]*id=["']tdata["'][^>]*>([\s\S]*?)<\/tbody>/i);
  const body = tbodyMatch ? tbodyMatch[1] : cleanedHtml;
  const rowMatches = body.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];

  const now = new Date().toISOString();
  const records: DrawRecord[] = [];

  for (const rowHtml of rowMatches) {
    const cells = Array.from(rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
      m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim(),
    );
    if (cells.length < 16) continue;
    const rawIssue = cells[0].replace(/\D/g, '');
    if (!rawIssue) continue;
    const issue = rawIssue.length === 5 ? `20${rawIssue}` : rawIssue;

    const redBalls = cells
      .slice(1, 7)
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 33)
      .sort((a, b) => a - b);
    const blueBall = Number(cells[7]);

    if (redBalls.length !== 6 || !Number.isInteger(blueBall) || blueBall < 1 || blueBall > 16) {
      continue;
    }

    records.push({
      issue,
      drawDate: normalizeDate(cells[15] ?? ''),
      redBalls,
      blueBall,
      poolMoney: parseIntSafe(cells[9]),
      prize1Count: parseIntSafe(cells[10]),
      prize1Amount: parseIntSafe(cells[11]),
      prize2Count: parseIntSafe(cells[12]),
      prize2Amount: parseIntSafe(cells[13]),
      prize3Count: 0,
      sales: parseIntSafe(cells[14]),
      source: '500',
      updatedAt: now,
    });
  }

  return records;
}

/**
 * 数据源 2：500 彩票网历史开奖数据表（支持自定义 URL/反代）
 */
export async function fetchFrom500(count = 30, urlTemplate = ''): Promise<DrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = renderUrlTemplate(urlTemplate, DEFAULT_500_URL, safeCount);

  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://datachart.500.com/ssq/history/history.shtml',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`500 彩票网 HTTP ${res.status}`);
  }

  const html = await res.text();
  const records = parse500HtmlDraws(html);

  if (records.length === 0) {
    throw new Error('500 彩票网未解析到有效开奖记录');
  }

  return records;
}

/**
 * 数据源 3：自定义 JSON 接口（兼容福彩官网 JSON 或标准 DrawRecord JSON 数组）
 */
export function parseCustomJsonDraws(payload: unknown): DrawRecord[] {
  if (!payload || typeof payload !== 'object') return [];

  // 1) 兼容福彩官网 { result: [...] }
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.result)) {
    const cwlParsed = parseCwlItems(obj.result as CwlResultItem[], 'custom');
    if (cwlParsed.length > 0) return cwlParsed;
  }

  // 2) 兼容数组或 { draws: [...] } / { data: [...] }
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(obj.draws)
      ? obj.draws
      : Array.isArray(obj.data)
        ? obj.data
        : [];

  const now = new Date().toISOString();
  const records: DrawRecord[] = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const issue = String(item.issue ?? item.code ?? '').trim();
    const rawReds = item.redBalls ?? item.red_balls ?? item.reds ?? item.red;
    const redBalls = (
      Array.isArray(rawReds)
        ? rawReds.map(Number)
        : typeof rawReds === 'string'
          ? rawReds.split(/[,，\s]+/).map(Number)
          : []
    )
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 33)
      .sort((a, b) => a - b);

    const blueBall = Number(item.blueBall ?? item.blue_ball ?? item.blue);
    if (!issue || redBalls.length !== 6 || !Number.isInteger(blueBall) || blueBall < 1 || blueBall > 16) {
      continue;
    }

    records.push({
      issue,
      drawDate: normalizeDate(String(item.drawDate ?? item.draw_date ?? item.date ?? '')),
      redBalls,
      blueBall,
      prize1Count: parseIntSafe(item.prize1Count as number | string | undefined),
      prize1Amount: parseIntSafe(item.prize1Amount as number | string | undefined),
      prize2Count: parseIntSafe(item.prize2Count as number | string | undefined),
      prize2Amount: parseIntSafe(item.prize2Amount as number | string | undefined),
      prize3Count: parseIntSafe(item.prize3Count as number | string | undefined),
      sales: parseIntSafe(item.sales as number | string | undefined),
      poolMoney: parseIntSafe((item.poolMoney ?? item.pool_money ?? item.poolmoney) as number | string | undefined),
      source: 'custom',
      updatedAt: now,
    });
  }

  return records;
}

export async function fetchFromCustom(urlTemplate: string, count = 30): Promise<DrawRecord[]> {
  if (!urlTemplate.trim()) {
    throw new Error('尚未配置自定义数据源 URL');
  }
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = urlTemplate.trim().replace(/\{count\}/g, String(safeCount));

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`自定义数据源 HTTP ${res.status}`);
  }

  const json = await res.json();
  const records = parseCustomJsonDraws(json);
  if (records.length === 0) {
    throw new Error('自定义数据源未解析到有效开奖记录');
  }
  return records;
}

export interface SyncResult {
  source: string;
  syncedCount: number;
  latestIssue: string;
  errors: string[];
}

export interface SyncConfigOptions {
  syncSourcePriority?: SyncSourcePriority;
  syncCwlUrl?: string;
  syncBackup500Url?: string;
  syncCustomUrl?: string;
}

export async function syncDrawsToDb(
  db: D1Database,
  count = 30,
  config?: Pick<
    InternalSettings,
    'syncSourcePriority' | 'syncCwlUrl' | 'syncBackup500Url' | 'syncCustomUrl'
  > | SyncConfigOptions,
): Promise<SyncResult> {
  const priority: SyncSourcePriority = config?.syncSourcePriority ?? 'cwl_first';
  const cwlUrl = config?.syncCwlUrl ?? '';
  const backup500Url = config?.syncBackup500Url ?? '';
  const customUrl = config?.syncCustomUrl ?? '';
  const hasCustom = Boolean(customUrl.trim());

  type SourceKey = 'cwl' | '500' | 'custom';
  let plan: SourceKey[] = [];

  switch (priority) {
    case '500_first':
      plan = ['500', 'cwl', ...(hasCustom ? (['custom'] as SourceKey[]) : [])];
      break;
    case 'custom_first':
      plan = [...(hasCustom ? (['custom'] as SourceKey[]) : []), 'cwl', '500'];
      break;
    case 'cwl_only':
      plan = ['cwl'];
      break;
    case '500_only':
      plan = ['500'];
      break;
    case 'custom_only':
      plan = ['custom'];
      break;
    case 'cwl_first':
    default:
      plan = ['cwl', '500', ...(hasCustom ? (['custom'] as SourceKey[]) : [])];
      break;
  }

  const errors: string[] = [];
  let draws: DrawRecord[] = [];
  let usedSource = '';

  for (const src of plan) {
    try {
      if (src === 'cwl') {
        draws = await fetchFromCwl(count, cwlUrl);
      } else if (src === '500') {
        draws = await fetchFrom500(count, backup500Url);
      } else {
        draws = await fetchFromCustom(customUrl, count);
      }
      usedSource = src;
      break;
    } catch (err) {
      errors.push(`${src} 拉取失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!usedSource || draws.length === 0) {
    throw new Error(errors.join('；') || '所有开奖数据源均拉取失败');
  }

  const syncedCount = await upsertDraws(db, draws);
  const sorted = [...draws].sort((a, b) => b.issue.localeCompare(a.issue));

  return {
    source: usedSource,
    syncedCount,
    latestIssue: sorted[0]?.issue ?? '',
    errors,
  };
}
