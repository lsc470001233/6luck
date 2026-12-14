import { Hono, type Context } from 'hono';
import { calculateDigitTicketSetPrize, DIGIT_GAME_META, validateDigitTicket } from '../shared/digits';
import { calculateDltTicketSetPrize, validateDltTicket } from '../shared/dlt';
import { calculateExtTicketSetPrize, EXT_GAME_META, validateExtTicket } from '../shared/ext-games';
import { calculateTicketSetPrize, validateTicket } from '../shared/ssq';
import type {
  DigitLotteryType,
  DigitTicketEntry,
  DltTicketEntry,
  DrawRecord,
  ExtLotteryType,
  ExtTicketEntry,
  LotteryType,
  TicketEntry,
} from '../shared/types';
import { getDigitDrawByIssue, getLatestDigitDraw, listDigitDraws } from './db/digit-draws';
import { getDltDrawByIssue, getLatestDltDraw, listDltDraws } from './db/dlt-draws';
import { getDrawByIssue, getLatestDraw, listDraws, upsertDraws } from './db/draws';
import { getExtDrawByIssue, getLatestExtDraw, listExtDraws } from './db/ext-draws';
import { getClientIp, getGuestOcrUsage, hashClientIp, incrementGuestOcrUsage } from './db/ocr-quota';
import {
  getInternalSettings,
  getPublicSettings,
  recordAutoSyncResult,
  recordDigitAutoSyncResult,
  recordDltAutoSyncResult,
  recordNotifyLastIssues,
  updateSettings,
  type UpdateSettingsInput,
} from './db/settings';
import type { Env } from './env';
import {
  createSessionToken,
  extractTokenFromRequest,
  SESSION_COOKIE_NAME,
  timingSafeEqual,
  verifySessionToken,
} from './services/auth';
import { syncDigitDrawsToDb } from './services/digit-fetcher';
import { syncDltDrawsToDb } from './services/dlt-fetcher';
import { syncExtDrawsToDb } from './services/ext-fetcher';
import { syncDrawsToDb } from './services/fetcher';
import { sendDrawNotification } from './services/notify';
import {
  agreeWorkersAiLicense,
  recognizeDigitTicketImage,
  recognizeDltTicketImage,
  recognizeExtTicketImage,
  recognizeTicketImage,
  testExternalVisionApi,
} from './services/ocr';
import { findMatchingSyncSlot, getBeijingTimeParts } from './services/schedule';

const app = new Hono<{ Bindings: Env }>();

function getAdminSecret(env: Env): string {
  return (env.ADMIN_PASSWORD ?? '').trim();
}

function parseLotteryType(raw: string | undefined): LotteryType {
  if (
    raw === 'dlt' ||
    raw === 'fc3d' ||
    raw === 'pl3' ||
    raw === 'pl5' ||
    raw === 'kl8' ||
    raw === 'qlc' ||
    raw === 'qxc'
  ) {
    return raw;
  }
  return 'ssq';
}

function isDigitLottery(t: LotteryType): t is DigitLotteryType {
  return t === 'fc3d' || t === 'pl3' || t === 'pl5';
}

function isExtLottery(t: LotteryType): t is ExtLotteryType {
  return t === 'kl8' || t === 'qlc' || t === 'qxc';
}

async function isAuthenticated(c: Context<{ Bindings: Env }>): Promise<boolean> {
  const secret = getAdminSecret(c.env);
  if (!secret) return false;
  const token = extractTokenFromRequest(c.req.raw);
  if (!token) return false;
  return verifySessionToken(token, secret);
}

async function requireAdmin(c: Context<{ Bindings: Env }>, next: () => Promise<void>) {
  const secret = getAdminSecret(c.env);
  if (!secret) {
    return c.json(
      { error: '服务端尚未配置 ADMIN_PASSWORD 环境变量，无法使用管理与识图功能' },
      503,
    );
  }
  const ok = await isAuthenticated(c);
  if (!ok) {
    return c.json({ error: '请先使用管理密码登录' }, 401);
  }
  await next();
}

// ==================== 健康检查 ====================
app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    adminConfigured: Boolean(getAdminSecret(c.env)),
    supportedLotteries: ['ssq', 'dlt', 'fc3d', 'pl3', 'pl5', 'kl8', 'qlc', 'qxc'],
    timestamp: new Date().toISOString(),
  });
});

// ==================== 公开：开奖查询（支持 ?type=ssq|dlt|fc3d|pl3|pl5） ====================
app.get('/api/draws', async (c) => {
  const lotteryType = parseLotteryType(c.req.query('type'));
  const issue = c.req.query('issue')?.trim();
  const limit = Number(c.req.query('limit') ?? 30);
  const offset = Number(c.req.query('offset') ?? 0);
  const safeLimit = Number.isFinite(limit) ? limit : 30;
  const safeOffset = Number.isFinite(offset) ? offset : 0;

  if (isExtLottery(lotteryType)) {
    if (issue) {
      const draw = await getExtDrawByIssue(c.env.DB, lotteryType, issue);
      if (!draw) return c.json({ error: `未找到${EXT_GAME_META[lotteryType].name}第 ${issue} 期开奖记录` }, 404);
      return c.json({ draws: [draw], total: 1 });
    }
    return c.json(await listExtDraws(c.env.DB, lotteryType, safeLimit, safeOffset));
  }

  if (isDigitLottery(lotteryType)) {
    if (issue) {
      const draw = await getDigitDrawByIssue(c.env.DB, lotteryType, issue);
      if (!draw) return c.json({ error: `未找到${DIGIT_GAME_META[lotteryType].name}第 ${issue} 期开奖记录` }, 404);
      return c.json({ draws: [draw], total: 1 });
    }
    return c.json(await listDigitDraws(c.env.DB, lotteryType, safeLimit, safeOffset));
  }

  if (lotteryType === 'dlt') {
    if (issue) {
      const draw = await getDltDrawByIssue(c.env.DB, issue);
      if (!draw) return c.json({ error: `未找到大乐透第 ${issue} 期开奖记录` }, 404);
      return c.json({ draws: [draw], total: 1 });
    }
    return c.json(await listDltDraws(c.env.DB, safeLimit, safeOffset));
  }

  if (issue) {
    const draw = await getDrawByIssue(c.env.DB, issue);
    if (!draw) return c.json({ error: `未找到双色球第 ${issue} 期开奖记录` }, 404);
    return c.json({ draws: [draw], total: 1 });
  }
  return c.json(await listDraws(c.env.DB, safeLimit, safeOffset));
});

app.get('/api/draws/latest', async (c) => {
  const lotteryType = parseLotteryType(c.req.query('type'));

  if (isExtLottery(lotteryType)) {
    let latest = await getLatestExtDraw(c.env.DB, lotteryType);
    if (!latest) {
      try {
        await syncExtDrawsToDb(c.env.DB, lotteryType, 30);
        latest = await getLatestExtDraw(c.env.DB, lotteryType);
      } catch {
        // ignore
      }
    }
    return c.json({ draw: latest });
  }

  if (isDigitLottery(lotteryType)) {
    let latest = await getLatestDigitDraw(c.env.DB, lotteryType);
    if (!latest) {
      try {
        await syncDigitDrawsToDb(c.env.DB, lotteryType, 30);
        latest = await getLatestDigitDraw(c.env.DB, lotteryType);
      } catch {
        // ignore
      }
    }
    return c.json({ draw: latest });
  }

  if (lotteryType === 'dlt') {
    let latest = await getLatestDltDraw(c.env.DB);
    if (!latest) {
      try {
        const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
        await syncDltDrawsToDb(c.env.DB, 30, settings);
        latest = await getLatestDltDraw(c.env.DB);
      } catch {
        // ignore
      }
    }
    return c.json({ draw: latest });
  }

  let latest = await getLatestDraw(c.env.DB);
  if (!latest) {
    try {
      const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
      await syncDrawsToDb(c.env.DB, 30, settings);
      latest = await getLatestDraw(c.env.DB);
    } catch {
      // ignore
    }
  }
  return c.json({ draw: latest });
});

// ==================== 公开：中奖判定与金额计算 ====================
app.post('/api/check', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    lotteryType?: LotteryType;
    issue?: string;
    entries?: unknown[];
  } | null;

  if (!body || !Array.isArray(body.entries) || body.entries.length === 0) {
    return c.json({ error: '请至少提供一组投注号码' }, 400);
  }
  if (body.entries.length > 50) {
    return c.json({ error: '单次最多核对 50 组号码' }, 400);
  }

  const lotteryType = parseLotteryType(body.lotteryType);

  if (isExtLottery(lotteryType)) {
    const extEntries = (body.entries as ExtTicketEntry[]).map((e) => ({
      ...e,
      lotteryType,
    })) as ExtTicketEntry[];
    for (let i = 0; i < extEntries.length; i++) {
      const err = validateExtTicket(extEntries[i]);
      if (err) return c.json({ error: `第 ${i + 1} 组号码有误：${err}` }, 400);
    }
    const draw = body.issue
      ? await getExtDrawByIssue(c.env.DB, lotteryType, body.issue)
      : await getLatestExtDraw(c.env.DB, lotteryType);
    if (!draw) {
      return c.json({ error: `暂无${EXT_GAME_META[lotteryType].name}开奖数据，请先同步` }, 404);
    }
    return c.json(calculateExtTicketSetPrize(extEntries, draw));
  }

  if (isDigitLottery(lotteryType)) {
    const digitEntries = (body.entries as DigitTicketEntry[]).map((e) => ({
      ...e,
      lotteryType,
    }));
    for (let i = 0; i < digitEntries.length; i++) {
      const err = validateDigitTicket(digitEntries[i]);
      if (err) return c.json({ error: `第 ${i + 1} 组号码有误：${err}` }, 400);
    }
    const draw = body.issue
      ? await getDigitDrawByIssue(c.env.DB, lotteryType, body.issue)
      : await getLatestDigitDraw(c.env.DB, lotteryType);
    if (!draw) {
      return c.json(
        { error: `暂无${DIGIT_GAME_META[lotteryType].name}开奖数据，请先同步` },
        404,
      );
    }
    return c.json(calculateDigitTicketSetPrize(digitEntries, draw));
  }

  if (lotteryType === 'dlt') {
    const dltEntries = body.entries as DltTicketEntry[];
    for (let i = 0; i < dltEntries.length; i++) {
      const err = validateDltTicket(dltEntries[i]);
      if (err) return c.json({ error: `第 ${i + 1} 组号码有误：${err}` }, 400);
    }
    const draw = body.issue
      ? await getDltDrawByIssue(c.env.DB, body.issue)
      : await getLatestDltDraw(c.env.DB);
    if (!draw) {
      return c.json({ error: '暂无大乐透开奖数据，请先同步历史开奖' }, 404);
    }
    return c.json(calculateDltTicketSetPrize(dltEntries, draw));
  }

  const ssqEntries = body.entries as TicketEntry[];
  for (let i = 0; i < ssqEntries.length; i++) {
    const err = validateTicket(ssqEntries[i]);
    if (err) return c.json({ error: `第 ${i + 1} 组号码有误：${err}` }, 400);
  }
  const draw = body.issue
    ? await getDrawByIssue(c.env.DB, body.issue)
    : await getLatestDraw(c.env.DB);
  if (!draw) {
    return c.json({ error: '暂无双色球开奖数据，请先同步历史开奖' }, 404);
  }
  return c.json(calculateTicketSetPrize(ssqEntries, draw));
});

// ==================== 公开：多期追号批量核对 ====================
app.post('/api/check-multi', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    lotteryType?: LotteryType;
    issues?: string[];
    entries?: unknown[];
  } | null;

  if (!body || !Array.isArray(body.entries) || body.entries.length === 0) {
    return c.json({ error: '请至少提供一组投注号码' }, 400);
  }
  if (!Array.isArray(body.issues) || body.issues.length === 0) {
    return c.json({ error: '请至少选择一个追号期号' }, 400);
  }
  const issues = body.issues.slice(0, 20);
  const lotteryType = parseLotteryType(body.lotteryType);

  const items: Array<{
    issue: string;
    drawDate: string;
    cost: number;
    totalGross: number;
    totalTax: number;
    totalNet: number;
    isWinner: boolean;
  }> = [];

  for (const issue of issues) {
    if (isExtLottery(lotteryType)) {
      const draw = await getExtDrawByIssue(c.env.DB, lotteryType, issue);
      if (!draw) continue;
      const extEntries = (body.entries as ExtTicketEntry[]).map((e) => ({
        ...e,
        lotteryType,
      })) as ExtTicketEntry[];
      const res = calculateExtTicketSetPrize(extEntries, draw);
      items.push({
        issue: draw.issue,
        drawDate: draw.drawDate,
        cost: res.totalCost,
        totalGross: res.totalGross,
        totalTax: res.totalTax,
        totalNet: res.totalNet,
        isWinner: res.isWinner,
      });
    } else if (isDigitLottery(lotteryType)) {
      const draw = await getDigitDrawByIssue(c.env.DB, lotteryType, issue);
      if (!draw) continue;
      const digitEntries = (body.entries as DigitTicketEntry[]).map((e) => ({
        ...e,
        lotteryType,
      }));
      const res = calculateDigitTicketSetPrize(digitEntries, draw);
      items.push({
        issue: draw.issue,
        drawDate: draw.drawDate,
        cost: res.totalCost,
        totalGross: res.totalGross,
        totalTax: res.totalTax,
        totalNet: res.totalNet,
        isWinner: res.isWinner,
      });
    } else if (lotteryType === 'dlt') {
      const draw = await getDltDrawByIssue(c.env.DB, issue);
      if (!draw) continue;
      const res = calculateDltTicketSetPrize(body.entries as DltTicketEntry[], draw);
      items.push({
        issue: draw.issue,
        drawDate: draw.drawDate,
        cost: res.totalCost,
        totalGross: res.totalGross,
        totalTax: res.totalTax,
        totalNet: res.totalNet,
        isWinner: res.isWinner,
      });
    } else {
      const draw = await getDrawByIssue(c.env.DB, issue);
      if (!draw) continue;
      const res = calculateTicketSetPrize(body.entries as TicketEntry[], draw);
      items.push({
        issue: draw.issue,
        drawDate: draw.drawDate,
        cost: res.totalCost,
        totalGross: res.totalGross,
        totalTax: res.totalTax,
        totalNet: res.totalNet,
        isWinner: res.isWinner,
      });
    }
  }

  return c.json({
    lotteryType,
    checkedCount: items.length,
    winningIssuesCount: items.filter((i) => i.isWinner).length,
    totalCost: items.reduce((s, i) => s + i.cost, 0),
    totalGross: Math.round(items.reduce((s, i) => s + i.totalGross, 0) * 100) / 100,
    totalTax: Math.round(items.reduce((s, i) => s + i.totalTax, 0) * 100) / 100,
    totalNet: Math.round(items.reduce((s, i) => s + i.totalNet, 0) * 100) / 100,
    items,
  });
});

// ==================== 鉴权接口 ====================
app.get('/api/auth/status', async (c) => {
  const configured = Boolean(getAdminSecret(c.env));
  const authenticated = configured ? await isAuthenticated(c) : false;
  return c.json({ configured, authenticated });
});

app.post('/api/auth/login', async (c) => {
  const secret = getAdminSecret(c.env);
  if (!secret) return c.json({ error: '服务端未配置 ADMIN_PASSWORD 环境变量' }, 503);

  const body = (await c.req.json().catch(() => null)) as { password?: string } | null;
  const password = body?.password ?? '';

  if (!password || !timingSafeEqual(password, secret)) {
    return c.json({ error: '管理密码错误' }, 401);
  }

  const token = await createSessionToken(secret);
  const isHttps = new URL(c.req.url).protocol === 'https:';
  const cookieAttrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${7 * 24 * 60 * 60}`,
    ...(isHttps ? ['Secure'] : []),
  ].join('; ');

  c.header('Set-Cookie', cookieAttrs);
  return c.json({ ok: true });
});

app.post('/api/auth/logout', (c) => {
  c.header('Set-Cookie', `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return c.json({ ok: true });
});

// ==================== 受保护：管理设置 ====================
app.get('/api/settings', requireAdmin, async (c) => {
  const settings = await getPublicSettings(c.env.DB, getAdminSecret(c.env));
  return c.json({ settings });
});

app.put('/api/settings', requireAdmin, async (c) => {
  const body = (await c.req.json().catch(() => null)) as UpdateSettingsInput | null;
  if (!body) return c.json({ error: '无效的请求参数' }, 400);
  const settings = await updateSettings(c.env.DB, getAdminSecret(c.env), body);
  return c.json({ settings });
});

app.post('/api/settings/test-external', requireAdmin, async (c) => {
  const internal = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
  const result = await testExternalVisionApi(internal);
  return c.json(result, result.ok ? 200 : 400);
});

app.post('/api/settings/test-notify', requireAdmin, async (c) => {
  const internal = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
  const result = await sendDrawNotification(
    {
      enabled: internal.notifyEnabled,
      type: internal.notifyType,
      target: internal.notifyTarget,
      extra: internal.notifyExtra,
    },
    '6luck 开奖推送测试',
    '如果您收到此消息，说明 6luck 的开奖自动推送通道配置成功！',
  );
  return c.json(result, result.ok ? 200 : 400);
});

app.post('/api/settings/agree-workers-ai', requireAdmin, async (c) => {
  const internal = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
  const result = await agreeWorkersAiLicense(c.env.AI, internal.workersAiModel);
  return c.json(result, result.ok ? 200 : 400);
});

// ==================== 公开：查询当前访客/管理员识图配额 ====================
app.get('/api/ocr/quota', async (c) => {
  const isAdmin = await isAuthenticated(c);
  const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));

  if (isAdmin) {
    return c.json({
      isAdmin: true,
      guestDailyLimit: settings.guestOcrDailyLimit,
      used: 0,
      remaining: null,
      allowed: true,
    });
  }

  const dayKey = getBeijingTimeParts(new Date()).dateStr;
  const ipHash = await hashClientIp(getClientIp(c.req.raw));
  const used = await getGuestOcrUsage(c.env.DB, ipHash, dayKey);
  const remaining = Math.max(0, settings.guestOcrDailyLimit - used);

  return c.json({
    isAdmin: false,
    guestDailyLimit: settings.guestOcrDailyLimit,
    used,
    remaining,
    allowed: settings.guestOcrDailyLimit > 0 && remaining > 0,
  });
});

// ==================== 双引擎彩票识图（管理员不限次；路人按 IP 每日限次） ====================
app.post('/api/ocr', async (c) => {
  const isAdmin = await isAuthenticated(c);
  const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));

  let dayKey = '';
  let ipHash = '';
  if (!isAdmin) {
    if (settings.guestOcrDailyLimit <= 0) {
      return c.json({ error: '当前未开放游客拍照识图，请登录管理员账号使用' }, 401);
    }
    dayKey = getBeijingTimeParts(new Date()).dateStr;
    ipHash = await hashClientIp(getClientIp(c.req.raw));
    const used = await getGuestOcrUsage(c.env.DB, ipHash, dayKey);
    if (used >= settings.guestOcrDailyLimit) {
      return c.json(
        {
          error: `今日免费拍照识图次数已用完（${settings.guestOcrDailyLimit} 次/天），请明天零点后再试，或登录管理员不限次数`,
        },
        429,
      );
    }
  }

  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get('image');
  const lotteryType = parseLotteryType(String(formData?.get('lotteryType') ?? 'ssq'));

  if (!file || !(file instanceof File)) {
    return c.json({ error: '请上传名为 image 的图片文件' }, 400);
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const mimeType = allowedTypes.includes(file.type) ? file.type : 'image/jpeg';

  if (file.size > 5 * 1024 * 1024) {
    return c.json({ error: '图片大小不能超过 5MB' }, 400);
  }

  const imageBytes = new Uint8Array(await file.arrayBuffer());

  try {
    const result = isExtLottery(lotteryType)
      ? await recognizeExtTicketImage(c.env.AI, settings, lotteryType, imageBytes, mimeType)
      : isDigitLottery(lotteryType)
        ? await recognizeDigitTicketImage(c.env.AI, settings, lotteryType, imageBytes, mimeType)
        : lotteryType === 'dlt'
          ? await recognizeDltTicketImage(c.env.AI, settings, imageBytes, mimeType)
          : await recognizeTicketImage(c.env.AI, settings, imageBytes, mimeType);

    if (!isAdmin && ipHash && dayKey) {
      await incrementGuestOcrUsage(c.env.DB, ipHash, dayKey);
    }
    return c.json(result);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : '图片识别失败，请稍后重试' },
      502,
    );
  }
});

// ==================== 受保护：开奖数据同步与手动补录 ====================
app.post('/api/sync', requireAdmin, async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    count?: number;
    lotteryType?: LotteryType;
  };
  const lotteryType = parseLotteryType(body.lotteryType);
  const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
  const count = Number.isFinite(body.count) ? Number(body.count) : settings.syncFetchCount;

  try {
    const result = isExtLottery(lotteryType)
      ? await syncExtDrawsToDb(c.env.DB, lotteryType, count)
      : isDigitLottery(lotteryType)
        ? await syncDigitDrawsToDb(c.env.DB, lotteryType, count)
        : lotteryType === 'dlt'
          ? await syncDltDrawsToDb(c.env.DB, count, settings)
          : await syncDrawsToDb(c.env.DB, count, settings);
    return c.json(result);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : '开奖数据同步失败' },
      502,
    );
  }
});

app.post('/api/draws/manual', requireAdmin, async (c) => {
  const body = (await c.req.json().catch(() => null)) as Partial<DrawRecord> | null;
  if (
    !body?.issue ||
    !body?.drawDate ||
    !Array.isArray(body.redBalls) ||
    body.redBalls.length !== 6 ||
    !Number.isInteger(body.blueBall)
  ) {
    return c.json({ error: '请填写完整的期号、开奖日期、6个红球和1个蓝球' }, 400);
  }

  const record: DrawRecord = {
    issue: String(body.issue).trim(),
    drawDate: String(body.drawDate).trim(),
    redBalls: body.redBalls.map(Number).sort((a, b) => a - b),
    blueBall: Number(body.blueBall),
    prize1Count: Number(body.prize1Count ?? 0),
    prize1Amount: Number(body.prize1Amount ?? 0),
    prize2Count: Number(body.prize2Count ?? 0),
    prize2Amount: Number(body.prize2Amount ?? 0),
    prize3Count: Number(body.prize3Count ?? 0),
    sales: Number(body.sales ?? 0),
    poolMoney: Number(body.poolMoney ?? 0),
    source: 'manual',
    updatedAt: new Date().toISOString(),
  };

  await upsertDraws(c.env.DB, [record]);
  return c.json({ ok: true, draw: record });
});

// ==================== SEO: robots.txt & sitemap.xml ====================
app.get('/robots.txt', (c) => {
  const origin = new URL(c.req.url).origin;
  const body = `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`;
  return c.text(body, 200, { 'Content-Type': 'text/plain; charset=utf-8' });
});

app.get('/sitemap.xml', (c) => {
  const origin = new URL(c.req.url).origin;
  const paths = ['', '/ssq', '/dlt', '/fc3d', '/pl3', '/pl5', '/kl8', '/qlc', '/qxc'];
  const today = new Date().toISOString().slice(0, 10);
  const urls = paths
    .map(
      (p) =>
        `  <url>\n    <loc>${origin}${p}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${p === '' ? '1.0' : '0.8'}</priority>\n  </url>`,
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
  return c.text(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
});

app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Not Found', 404);
});

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        const settings = await getInternalSettings(env.DB, getAdminSecret(env));
        const now = new Date(controller.scheduledTime || Date.now());
        const notifiedIssues = { ...settings.notifyLastIssues };
        let notifiedChanged = false;

        const maybePush = async (key: string, issue: string, title: string, body: string) => {
          if (!settings.notifyEnabled || !settings.notifyTarget || !issue) return;
          if (notifiedIssues[key] === issue) return;
          try {
            const res = await sendDrawNotification(
              {
                enabled: settings.notifyEnabled,
                type: settings.notifyType,
                target: settings.notifyTarget,
                extra: settings.notifyExtra,
              },
              title,
              body,
            );
            if (res.ok) {
              notifiedIssues[key] = issue;
              notifiedChanged = true;
            }
          } catch {
            // ignore push errors in cron
          }
        };

        // 1) 双色球自动拉取
        const ssqSlot = findMatchingSyncSlot(
          now,
          settings.syncEnabled,
          settings.syncDays,
          settings.syncTimes,
          settings.lastAutoSyncSlot,
        );
        if (ssqSlot) {
          try {
            const res = await syncDrawsToDb(env.DB, settings.syncFetchCount, settings);
            await recordAutoSyncResult(
              env.DB,
              ssqSlot,
              `成功 (${res.source}) · 更新 ${res.syncedCount} 期 · 最新 ${res.latestIssue}`,
            );
            const latest = await getLatestDraw(env.DB);
            if (latest) {
              await maybePush(
                'ssq',
                latest.issue,
                `双色球 第 ${latest.issue} 期开奖`,
                `红球：${latest.redBalls.map((n) => String(n).padStart(2, '0')).join(' ')} + 蓝球：${String(latest.blueBall).padStart(2, '0')}（${latest.drawDate}）`,
              );
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            await recordAutoSyncResult(env.DB, ssqSlot, `失败: ${msg.slice(0, 160)}`);
          }
        }

        // 2) 超级大乐透自动拉取
        const dltSlot = findMatchingSyncSlot(
          now,
          settings.dltSyncEnabled,
          settings.dltSyncDays,
          settings.dltSyncTimes,
          settings.dltLastAutoSyncSlot,
        );
        if (dltSlot) {
          try {
            const res = await syncDltDrawsToDb(env.DB, settings.syncFetchCount, settings);
            await recordDltAutoSyncResult(
              env.DB,
              dltSlot,
              `成功 (${res.source}) · 更新 ${res.syncedCount} 期 · 最新 ${res.latestIssue}`,
            );
            const latest = await getLatestDltDraw(env.DB);
            if (latest) {
              await maybePush(
                'dlt',
                latest.issue,
                `超级大乐透 第 ${latest.issue} 期开奖`,
                `前区：${latest.frontBalls.map((n) => String(n).padStart(2, '0')).join(' ')} + 后区：${latest.backBalls.map((n) => String(n).padStart(2, '0')).join(' ')}（${latest.drawDate}）`,
              );
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            await recordDltAutoSyncResult(env.DB, dltSlot, `失败: ${msg.slice(0, 160)}`);
          }
        }

        // 3) 每日数字彩（福彩3D / 排列3 / 排列5 / 快乐8 / 七乐彩 / 七星彩）
        const digitSlot = findMatchingSyncSlot(
          now,
          settings.digitSyncEnabled,
          [0, 1, 2, 3, 4, 5, 6],
          settings.digitSyncTimes,
          settings.digitLastAutoSyncSlot,
        );
        if (digitSlot) {
          const summaryParts: string[] = [];
          for (const game of ['fc3d', 'pl3', 'pl5'] as DigitLotteryType[]) {
            try {
              const r = await syncDigitDrawsToDb(env.DB, game, settings.syncFetchCount);
              summaryParts.push(`${game}:${r.latestIssue}`);
            } catch {
              summaryParts.push(`${game}:失败`);
            }
          }
          for (const extGame of ['kl8', 'qlc', 'qxc'] as ExtLotteryType[]) {
            try {
              const r = await syncExtDrawsToDb(env.DB, extGame, settings.syncFetchCount);
              summaryParts.push(`${extGame}:${r.latestIssue}`);
            } catch {
              summaryParts.push(`${extGame}:失败`);
            }
          }
          await recordDigitAutoSyncResult(env.DB, digitSlot, summaryParts.join(' | '));
        }

        if (notifiedChanged) {
          await recordNotifyLastIssues(env.DB, notifiedIssues);
        }
      })(),
    );
  },
};
