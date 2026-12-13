import type { ExtDrawRecord, ExtLotteryType } from '../../shared/types';
import { upsertExtDraws } from '../db/ext-draws';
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
 * 解析 500 彩票网纯 XML 列表（kl8 / qlc / qxc 通用）
 * <row expect="2026332" opencode="04,07,...,73" opentime="2026-12-12 21:30:00" .../>
 */
export function parse500XmlDraws(
  xml: string,
  lotteryType: ExtLotteryType,
  limit = 30,
): ExtDrawRecord[] {
  const rows = Array.from(xml.matchAll(/<row\s+([^>]+?)\/?\s*>/gi));
  const now = new Date().toISOString();
  const records: ExtDrawRecord[] = [];

  for (const match of rows) {
    if (records.length >= limit) break;
    const attrs = match[1];
    const expect = attrs.match(/expect=["']([^"']+)["']/i)?.[1] ?? '';
    const opencode = attrs.match(/opencode=["']([^"']+)["']/i)?.[1] ?? '';
    const opentime = attrs.match(/opentime=["']([^"']+)["']/i)?.[1] ?? '';

    const issue = normalizeIssue(expect);
    if (!issue || !opencode) continue;

    if (lotteryType === 'kl8') {
      const nums = opencode
        .split(/[,+\s|]+/)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 80)
        .sort((a, b) => a - b);
      if (nums.length !== 20) continue;
      records.push({
        lotteryType: 'kl8',
        issue,
        drawDate: normalizeDate(opentime),
        mainNumbers: nums,
        floatingPrizes: {},
        sales: 0,
        poolMoney: 0,
        source: '500',
        updatedAt: now,
      });
    } else if (lotteryType === 'qlc') {
      const [mainPart, specialPart] = opencode.split('|');
      const mainNumbers = (mainPart ?? '')
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 30)
        .sort((a, b) => a - b);
      const specialNumber = Number((specialPart ?? '').trim());
      if (mainNumbers.length !== 7 || !Number.isInteger(specialNumber) || specialNumber < 1 || specialNumber > 30) {
        continue;
      }
      records.push({
        lotteryType: 'qlc',
        issue,
        drawDate: normalizeDate(opentime),
        mainNumbers,
        specialNumber,
        floatingPrizes: {},
        sales: 0,
        poolMoney: 0,
        source: '500',
        updatedAt: now,
      });
    } else if (lotteryType === 'qxc') {
      const nums = opencode
        .split(/[,|\s+]+/)
        .map(Number)
        .filter((n) => Number.isInteger(n));
      if (nums.length !== 7) continue;
      records.push({
        lotteryType: 'qxc',
        issue,
        drawDate: normalizeDate(opentime),
        mainNumbers: nums,
        floatingPrizes: {},
        sales: 0,
        poolMoney: 0,
        source: '500',
        updatedAt: now,
      });
    }
  }

  return records;
}

/**
 * 解析体彩官网七星彩 JSON (gameNo=04)
 */
export function parseSportteryQxcJson(payload: unknown): ExtDrawRecord[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as {
    value?: {
      list?: Array<{
        lotteryDrawNum?: string;
        lotteryDrawResult?: string;
        lotteryDrawTime?: string;
        totalSaleAmount?: string;
        poolBalanceAfterdraw?: string;
        prizeLevelList?: Array<{
          prizeLevel?: string;
          stakeAmountFormat?: string;
          stakeAmount?: string;
        }>;
      }>;
    };
  };
  const list = data.value?.list;
  if (!Array.isArray(list)) return [];

  const now = new Date().toISOString();
  const records: ExtDrawRecord[] = [];

  for (const item of list) {
    const issue = normalizeIssue(item.lotteryDrawNum ?? '');
    const nums = (item.lotteryDrawResult ?? '')
      .trim()
      .split(/\s+/)
      .map(Number)
      .filter((n) => Number.isInteger(n));
    if (!issue || nums.length !== 7) continue;

    const levels = item.prizeLevelList ?? [];
    const p1 = levels.find((l) => l.prizeLevel === '一等奖');
    const p2 = levels.find((l) => l.prizeLevel === '二等奖');
    const floatingPrizes: Record<string, number> = {
      '1': parseIntSafe(p1?.stakeAmountFormat ?? p1?.stakeAmount),
      '2': parseIntSafe(p2?.stakeAmountFormat ?? p2?.stakeAmount),
    };

    records.push({
      lotteryType: 'qxc',
      issue,
      drawDate: normalizeDate(item.lotteryDrawTime ?? ''),
      mainNumbers: nums,
      floatingPrizes,
      sales: parseIntSafe(item.totalSaleAmount),
      poolMoney: parseIntSafe(item.poolBalanceAfterdraw),
      source: 'sporttery',
      updatedAt: now,
    });
  }

  return records;
}

async function fetch500Xml(lotteryType: ExtLotteryType, count: number): Promise<ExtDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = `https://kaijiang.500.com/static/info/kaijiang/xml/${lotteryType}/list.xml`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`500 XML (${lotteryType}) HTTP ${res.status}`);
  const xml = await res.text();
  const records = parse500XmlDraws(xml, lotteryType, safeCount);
  if (records.length === 0) throw new Error(`500 XML (${lotteryType}) 未解析到有效记录`);
  return records;
}

async function fetchSportteryQxc(count: number): Promise<ExtDrawRecord[]> {
  const safeCount = Math.min(Math.max(count, 1), 100);
  const url = `https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=04&provinceId=0&pageSize=${safeCount}&isVerify=1&pageNo=1`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0',
      Referer: 'https://static.sporttery.cn/',
      Accept: 'application/json, text/plain, */*',
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`体彩官网(七星彩) HTTP ${res.status}`);
  const json = await res.json();
  const records = parseSportteryQxcJson(json);
  if (records.length === 0) throw new Error('体彩官网(七星彩) 未解析到有效记录');
  return records;
}

export async function syncExtDrawsToDb(
  db: D1Database,
  lotteryType: ExtLotteryType,
  count = 30,
): Promise<SyncResult> {
  const errors: string[] = [];
  let draws: ExtDrawRecord[] = [];
  let source = '';

  if (lotteryType === 'qxc') {
    try {
      draws = await fetchSportteryQxc(count);
      source = 'sporttery';
    } catch (err) {
      errors.push(`sporttery失败: ${err instanceof Error ? err.message : String(err)}`);
      try {
        draws = await fetch500Xml('qxc', count);
        source = '500';
      } catch (err2) {
        errors.push(`500失败: ${err2 instanceof Error ? err2.message : String(err2)}`);
        throw new Error(errors.join('；'));
      }
    }
  } else {
    try {
      draws = await fetch500Xml(lotteryType, count);
      source = '500';
    } catch (err) {
      errors.push(`500失败: ${err instanceof Error ? err.message : String(err)}`);
      throw new Error(errors.join('；'));
    }
  }

  const syncedCount = await upsertExtDraws(db, draws);
  const sorted = [...draws].sort((a, b) => b.issue.localeCompare(a.issue));

  return {
    source,
    syncedCount,
    latestIssue: sorted[0]?.issue ?? '',
    errors,
  };
}
