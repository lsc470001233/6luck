import { Hono, type Context } from 'hono';
import { calculateTicketSetPrize, validateTicket } from '../shared/ssq';
import type { DrawRecord, TicketEntry } from '../shared/types';
import { getDrawByIssue, getLatestDraw, listDraws, upsertDraws } from './db/draws';
import {
  getInternalSettings,
  getPublicSettings,
  recordAutoSyncResult,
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
import { syncDrawsToDb } from './services/fetcher';
import { recognizeTicketImage, testExternalVisionApi } from './services/ocr';
import { findMatchingSyncSlot } from './services/schedule';

const app = new Hono<{ Bindings: Env }>();

function getAdminSecret(env: Env): string {
  return (env.ADMIN_PASSWORD ?? '').trim();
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
    timestamp: new Date().toISOString(),
  });
});

// ==================== 公开：开奖查询 ====================
app.get('/api/draws', async (c) => {
  const issue = c.req.query('issue')?.trim();
  if (issue) {
    const draw = await getDrawByIssue(c.env.DB, issue);
    if (!draw) return c.json({ error: `未找到第 ${issue} 期开奖记录` }, 404);
    return c.json({ draws: [draw], total: 1 });
  }

  const limit = Number(c.req.query('limit') ?? 30);
  const offset = Number(c.req.query('offset') ?? 0);
  const result = await listDraws(c.env.DB, Number.isFinite(limit) ? limit : 30, Number.isFinite(offset) ? offset : 0);
  return c.json(result);
});

app.get('/api/draws/latest', async (c) => {
  let latest = await getLatestDraw(c.env.DB);
  if (!latest) {
    try {
      const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
      await syncDrawsToDb(c.env.DB, 30, settings);
      latest = await getLatestDraw(c.env.DB);
    } catch {
      // 拉取失败时返回 null，由前端引导手动同步
    }
  }
  return c.json({ draw: latest });
});

// ==================== 公开：中奖判定与金额计算 ====================
app.post('/api/check', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    issue?: string;
    entries?: TicketEntry[];
  } | null;

  if (!body || !Array.isArray(body.entries) || body.entries.length === 0) {
    return c.json({ error: '请至少提供一组投注号码' }, 400);
  }
  if (body.entries.length > 50) {
    return c.json({ error: '单次最多核对 50 组号码' }, 400);
  }

  for (let i = 0; i < body.entries.length; i++) {
    const err = validateTicket(body.entries[i]);
    if (err) {
      return c.json({ error: `第 ${i + 1} 组号码有误：${err}` }, 400);
    }
  }

  const draw = body.issue
    ? await getDrawByIssue(c.env.DB, body.issue)
    : await getLatestDraw(c.env.DB);

  if (!draw) {
    return c.json(
      {
        error: body.issue
          ? `未找到第 ${body.issue} 期开奖数据，请先同步历史开奖`
          : '暂无开奖数据，请先在管理设置中同步开奖信息',
      },
      404,
    );
  }

  const summary = calculateTicketSetPrize(body.entries, draw);
  return c.json(summary);
});

// ==================== 鉴权接口 ====================
app.get('/api/auth/status', async (c) => {
  const configured = Boolean(getAdminSecret(c.env));
  const authenticated = configured ? await isAuthenticated(c) : false;
  return c.json({ configured, authenticated });
});

app.post('/api/auth/login', async (c) => {
  const secret = getAdminSecret(c.env);
  if (!secret) {
    return c.json({ error: '服务端未配置 ADMIN_PASSWORD 环境变量' }, 503);
  }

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
  if (!body) {
    return c.json({ error: '无效的请求参数' }, 400);
  }
  const settings = await updateSettings(c.env.DB, getAdminSecret(c.env), body);
  return c.json({ settings });
});

app.post('/api/settings/test-external', requireAdmin, async (c) => {
  const internal = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
  const result = await testExternalVisionApi(internal);
  return c.json(result, result.ok ? 200 : 400);
});

// ==================== 受保护：双引擎彩票识图（OCR） ====================
app.post('/api/ocr', requireAdmin, async (c) => {
  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get('image');

  if (!file || !(file instanceof File)) {
    return c.json({ error: '请上传名为 image 的图片文件' }, 400);
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const mimeType = allowedTypes.includes(file.type) ? file.type : 'image/jpeg';

  if (file.size > 5 * 1024 * 1024) {
    return c.json({ error: '图片大小不能超过 5MB' }, 400);
  }

  const imageBytes = new Uint8Array(await file.arrayBuffer());
  const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));

  try {
    const result = await recognizeTicketImage(c.env.AI, settings, imageBytes, mimeType);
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
  const body = (await c.req.json().catch(() => ({}))) as { count?: number };
  const settings = await getInternalSettings(c.env.DB, getAdminSecret(c.env));
  const count = Number.isFinite(body.count) ? Number(body.count) : settings.syncFetchCount;
  try {
    const result = await syncDrawsToDb(c.env.DB, count, settings);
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

// 其余非 /api 请求交由静态资源（SPA）处理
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
        const slotKey = findMatchingSyncSlot(
          now,
          settings.syncEnabled,
          settings.syncDays,
          settings.syncTimes,
          settings.lastAutoSyncSlot,
        );
        if (!slotKey) return;

        try {
          const res = await syncDrawsToDb(env.DB, settings.syncFetchCount, settings);
          await recordAutoSyncResult(
            env.DB,
            slotKey,
            `成功 (${res.source}) · 更新 ${res.syncedCount} 期 · 最新 ${res.latestIssue}`,
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await recordAutoSyncResult(env.DB, slotKey, `失败: ${msg.slice(0, 160)}`);
          console.error('[6luck cron] syncDrawsToDb failed:', err);
        }
      })(),
    );
  },
};
