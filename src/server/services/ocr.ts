import { DIGIT_GAME_META, validateDigitTicket } from '../../shared/digits';
import { validateDltTicket } from '../../shared/dlt';
import { EXT_GAME_META, validateExtTicket } from '../../shared/ext-games';
import { validateTicket } from '../../shared/ssq';
import type {
  DigitLotteryType,
  DigitOcrResult,
  DigitPlayMode,
  DigitTicketEntry,
  DltOcrResult,
  DltTicketEntry,
  ExtLotteryType,
  ExtTicketEntry,
  OcrResult,
  TicketEntry,
} from '../../shared/types';
import type { InternalSettings } from '../db/settings';

const OCR_SYSTEM_PROMPT = `你是一个专业的中国福利彩票“双色球”票面识别助手。
请仔细识别图片中的双色球彩票信息，并严格仅输出一个 JSON 对象，不要包含任何额外的解释、问候语或 Markdown 以外的内容。

JSON 结构必须符合以下格式：
{
  "issue": "7位期号字符串，如 2026145；无法识别时为 null",
  "entries": [
    // 单式玩法示例（6个红球 01-33 + 1个蓝球 01-16）
    { "type": "single", "reds": [1, 5, 12, 18, 25, 31], "blue": 8, "multiple": 1 },
    // 复式玩法示例（红球>=6个或蓝球>=2个）
    { "type": "multiple", "reds": [1, 5, 12, 18, 25, 31, 33], "blues": [8, 12], "multiple": 1 },
    // 胆拖玩法示例
    { "type": "dantuo", "redDan": [1, 5], "redTuo": [12, 18, 25, 31, 33], "blues": [8], "multiple": 1 }
  ],
  "notes": "如有模糊、反光或不确定的数字，在此简要说明，否则为空字符串"
}

识别注意事项：
1. 红球号码范围 1-33，蓝球号码范围 1-16，所有号码输出为整数。
2. 如果票面有多注单式号码（如 A/B/C/D/E 五注），请将每一注都作为独立对象放入 entries 数组中。
3. 注意识别票面上的“倍数”（如 2倍、5倍），若未标明或为 1 倍则 multiple 填 1。
4. 切勿编造票面上不存在的号码。`;

interface RawOcrPayload {
  issue?: unknown;
  entries?: unknown[];
  notes?: unknown;
}

function toIntArray(val: unknown): number[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const item of val) {
    const n = typeof item === 'number' ? Math.round(item) : Number(String(item).trim());
    if (Number.isInteger(n) && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out.sort((a, b) => a - b);
}

function normalizeIssue(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const digits = String(val).replace(/\D/g, '');
  if (digits.length === 7) return digits;
  if (digits.length === 5) return `20${digits}`;
  return null;
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * 容错解析视觉模型输出的文本为标准 OcrResult 字段
 */
export function parseOcrResponse(rawText: string): {
  issue: string | null;
  entries: TicketEntry[];
  notes: string;
  warnings: string[];
} {
  const warnings: string[] = [];
  let parsed: RawOcrPayload;

  try {
    const jsonStr = extractJsonString(rawText);
    parsed = JSON.parse(jsonStr) as RawOcrPayload;
  } catch {
    throw new Error('视觉模型返回结果无法解析为 JSON');
  }

  const issue = normalizeIssue(parsed.issue);
  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim() : '';
  const entries: TicketEntry[] = [];

  if (!Array.isArray(parsed.entries)) {
    warnings.push('未在识别结果中找到号码列表');
    return { issue, entries, notes, warnings };
  }

  parsed.entries.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const rawMultiple = Number(item.multiple ?? 1);
    const multiple = Number.isInteger(rawMultiple) && rawMultiple >= 1 && rawMultiple <= 99 ? rawMultiple : 1;

    let entry: TicketEntry | null = null;
    const typeStr = String(item.type ?? 'single').toLowerCase();

    if (typeStr === 'dantuo' || (Array.isArray(item.redDan) && item.redDan.length > 0)) {
      const redDan = toIntArray(item.redDan);
      const redTuo = toIntArray(item.redTuo);
      const blues = Array.isArray(item.blues)
        ? toIntArray(item.blues)
        : item.blue !== undefined
          ? toIntArray([item.blue])
          : [];
      entry = { type: 'dantuo', redDan, redTuo, blues, multiple };
    } else {
      const reds = toIntArray(item.reds);
      const blues = Array.isArray(item.blues)
        ? toIntArray(item.blues)
        : item.blue !== undefined
          ? toIntArray([item.blue])
          : [];

      if (typeStr === 'multiple' || reds.length > 6 || blues.length > 1) {
        entry = { type: 'multiple', reds, blues, multiple };
      } else if (blues.length === 1) {
        entry = { type: 'single', reds, blue: blues[0], multiple };
      }
    }

    if (!entry) {
      warnings.push(`第 ${idx + 1} 注结构不完整，已跳过`);
      return;
    }

    const err = validateTicket(entry);
    if (err) {
      warnings.push(`第 ${idx + 1} 注识别异常（${err}），已跳过，请人工核对`);
      return;
    }

    entries.push(entry);
  });

  return { issue, entries, notes, warnings };
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function runWorkersAiOcr(
  ai: Ai,
  model: string,
  imageBytes: Uint8Array,
  mimeType: string,
  systemPrompt = OCR_SYSTEM_PROMPT,
  userPrompt = '请识别这张中国福利彩票双色球票面的期号、玩法、倍数和全部红蓝球号码，并严格返回 JSON。',
): Promise<string> {
  const dataUri = `data:${mimeType};base64,${uint8ArrayToBase64(imageBytes)}`;
  const response = (await (ai as unknown as {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  }).run(model, {
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: userPrompt },
          { type: 'image_url', image_url: { url: dataUri } },
        ],
      },
    ],
    max_tokens: 1024,
    temperature: 0.1,
  })) as { response?: string; choices?: Array<{ message?: { content?: string } }> };

  const text =
    response?.response ??
    response?.choices?.[0]?.message?.content ??
    (typeof response === 'string' ? response : '');

  if (!text) {
    throw new Error('Workers AI 返回空内容');
  }
  return text;
}

async function runExternalVisionOcr(
  settings: InternalSettings,
  imageBytes: Uint8Array,
  mimeType: string,
  systemPrompt = OCR_SYSTEM_PROMPT,
  userPrompt = '请识别这张中国福利彩票双色球票面的期号、玩法、倍数和全部红蓝球号码，并严格返回 JSON。',
): Promise<string> {
  const baseUrl = settings.externalApiBaseUrl.replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;
  const dataUri = `data:${mimeType};base64,${uint8ArrayToBase64(imageBytes)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.externalApiKey}`,
    },
    body: JSON.stringify({
      model: settings.externalApiModel,
      temperature: 0.1,
      max_tokens: 1024,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: userPrompt,
            },
            {
              type: 'image_url',
              image_url: { url: dataUri },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`外部 API HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((c) => c.text ?? '').join('\n')
    : (content ?? '');

  if (!text) {
    throw new Error('外部视觉 API 返回空内容');
  }
  return text;
}

export async function testExternalVisionApi(settings: InternalSettings): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!settings.externalApiBaseUrl || !settings.externalApiKey || !settings.externalApiModel) {
    return { ok: false, message: '请先完整填写外部 API Base URL、API Key 和 Model 名称' };
  }

  const baseUrl = settings.externalApiBaseUrl.replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.externalApiKey}`,
    },
    body: JSON.stringify({
      model: settings.externalApiModel,
      max_tokens: 16,
      messages: [{ role: 'user', content: '请回复 OK' }],
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    return { ok: false, message: `请求失败 (HTTP ${res.status}): ${errBody.slice(0, 180)}` };
  }

  return { ok: true, message: `连接成功，模型 ${settings.externalApiModel} 响应正常` };
}

export async function recognizeTicketImage(
  ai: Ai,
  settings: InternalSettings,
  imageBytes: Uint8Array,
  mimeType: string,
): Promise<OcrResult> {
  const hasExternal = Boolean(
    settings.externalApiBaseUrl && settings.externalApiKey && settings.externalApiModel,
  );

  type Engine = 'workers_ai' | 'external';
  let plan: Engine[] = [];

  if (!hasExternal) {
    if (settings.ocrPriority === 'external_only') {
      throw new Error('当前设置为“仅使用外部 API”，但尚未完整配置外部 API 参数');
    }
    plan = ['workers_ai'];
  } else {
    switch (settings.ocrPriority) {
      case 'external_first':
        plan = ['external', 'workers_ai'];
        break;
      case 'workers_ai_only':
        plan = ['workers_ai'];
        break;
      case 'external_only':
        plan = ['external'];
        break;
      case 'workers_ai_first':
      default:
        plan = ['workers_ai', 'external'];
        break;
    }
  }

  const errors: string[] = [];

  for (let i = 0; i < plan.length; i++) {
    const engine = plan[i];
    try {
      const rawText =
        engine === 'workers_ai'
          ? await runWorkersAiOcr(ai, settings.workersAiModel, imageBytes, mimeType)
          : await runExternalVisionOcr(settings, imageBytes, mimeType);

      const parsed = parseOcrResponse(rawText);

      // 若还有备选引擎且当前引擎完全没有识别出有效号码，则尝试回退
      if (parsed.entries.length === 0 && i < plan.length - 1) {
        errors.push(`${engine} 未识别出有效号码，已自动回退`);
        continue;
      }

      return {
        ...parsed,
        warnings: [...errors, ...parsed.warnings],
        engineUsed: engine,
        fallbackUsed: i > 0,
      };
    } catch (err) {
      errors.push(`${engine} 识别失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(errors.join('；'));
}

const DLT_OCR_SYSTEM_PROMPT = `你是一个专业的中国体育彩票“超级大乐透”票面识别助手。
请仔细识别图片中的超级大乐透彩票信息，并严格仅输出一个 JSON 对象，不要包含任何额外的解释或问候语。

JSON 结构必须符合以下格式：
{
  "issue": "期号字符串，如 2026142 或 26142；无法识别时为 null",
  "entries": [
    // 单式（5个前区 01-35 + 2个后区 01-12）
    { "type": "single", "fronts": [1, 8, 15, 23, 31], "backs": [3, 9], "multiple": 1, "additional": false },
    // 复式（前区>5或后区>2）
    { "type": "multiple", "fronts": [1, 8, 15, 23, 31, 35], "backs": [3, 9, 12], "multiple": 1, "additional": true },
    // 胆拖
    { "type": "dantuo", "frontDan": [1, 8], "frontTuo": [15, 23, 31, 35], "backDan": [3], "backTuo": [9, 12], "multiple": 1, "additional": false }
  ],
  "notes": "如有模糊、反光或不确定的数字，在此简要说明，否则为空字符串"
}

识别注意事项：
1. 前区号码范围 1-35，后区号码范围 1-12，全部输出为整数。
2. 请特别留意票面是否标注“追加投注”（每注 3 元）；若是则 additional 为 true，否则为 false。
3. 多注单式请逐注放入 entries 数组。切勿编造票面上不存在的号码。`;

export function parseDltOcrResponse(rawText: string): {
  issue: string | null;
  entries: DltTicketEntry[];
  notes: string;
  warnings: string[];
} {
  const warnings: string[] = [];
  let parsed: RawOcrPayload;
  try {
    parsed = JSON.parse(extractJsonString(rawText)) as RawOcrPayload;
  } catch {
    throw new Error('视觉模型返回结果无法解析为 JSON');
  }

  const issue = normalizeIssue(parsed.issue);
  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim() : '';
  const entries: DltTicketEntry[] = [];

  if (!Array.isArray(parsed.entries)) {
    warnings.push('未在识别结果中找到大乐透号码列表');
    return { issue, entries, notes, warnings };
  }

  parsed.entries.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const rawMultiple = Number(item.multiple ?? 1);
    const multiple = Number.isInteger(rawMultiple) && rawMultiple >= 1 && rawMultiple <= 99 ? rawMultiple : 1;
    const additional = Boolean(item.additional);
    const typeStr = String(item.type ?? 'single').toLowerCase();

    let entry: DltTicketEntry | null = null;
    if (typeStr === 'dantuo' || (Array.isArray(item.frontDan) && item.frontDan.length > 0)) {
      entry = {
        type: 'dantuo',
        frontDan: toIntArray(item.frontDan),
        frontTuo: toIntArray(item.frontTuo),
        backDan: toIntArray(item.backDan),
        backTuo: toIntArray(item.backTuo),
        multiple,
        additional,
      };
    } else {
      const fronts = toIntArray(item.fronts);
      const backs = toIntArray(item.backs);
      if (typeStr === 'multiple' || fronts.length > 5 || backs.length > 2) {
        entry = { type: 'multiple', fronts, backs, multiple, additional };
      } else {
        entry = { type: 'single', fronts, backs, multiple, additional };
      }
    }

    const err = validateDltTicket(entry);
    if (err) {
      warnings.push(`第 ${idx + 1} 注识别异常（${err}），已跳过，请人工核对`);
      return;
    }
    entries.push(entry);
  });

  return { issue, entries, notes, warnings };
}

export async function recognizeDltTicketImage(
  ai: Ai,
  settings: InternalSettings,
  imageBytes: Uint8Array,
  mimeType: string,
): Promise<DltOcrResult> {
  const hasExternal = Boolean(
    settings.externalApiBaseUrl && settings.externalApiKey && settings.externalApiModel,
  );

  type Engine = 'workers_ai' | 'external';
  let plan: Engine[] = [];

  if (!hasExternal) {
    if (settings.ocrPriority === 'external_only') {
      throw new Error('当前设置为“仅使用外部 API”，但尚未完整配置外部 API 参数');
    }
    plan = ['workers_ai'];
  } else {
    switch (settings.ocrPriority) {
      case 'external_first':
        plan = ['external', 'workers_ai'];
        break;
      case 'workers_ai_only':
        plan = ['workers_ai'];
        break;
      case 'external_only':
        plan = ['external'];
        break;
      case 'workers_ai_first':
      default:
        plan = ['workers_ai', 'external'];
        break;
    }
  }

  const userPrompt =
    '请识别这张中国体育彩票超级大乐透票面的期号、玩法、倍数、是否追加以及全部前区和后区号码，并严格返回 JSON。';
  const errors: string[] = [];

  for (let i = 0; i < plan.length; i++) {
    const engine = plan[i];
    try {
      const rawText =
        engine === 'workers_ai'
          ? await runWorkersAiOcr(ai, settings.workersAiModel, imageBytes, mimeType, DLT_OCR_SYSTEM_PROMPT, userPrompt)
          : await runExternalVisionOcr(settings, imageBytes, mimeType, DLT_OCR_SYSTEM_PROMPT, userPrompt);

      const parsed = parseDltOcrResponse(rawText);
      if (parsed.entries.length === 0 && i < plan.length - 1) {
        errors.push(`${engine} 未识别出有效大乐透号码，已自动回退`);
        continue;
      }

      return {
        ...parsed,
        warnings: [...errors, ...parsed.warnings],
        engineUsed: engine,
        fallbackUsed: i > 0,
      };
    } catch (err) {
      errors.push(`${engine} 识别失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(errors.join('；'));
}

function buildDigitOcrPrompt(lotteryType: DigitLotteryType): string {
  const meta = DIGIT_GAME_META[lotteryType];
  return `你是一个专业的中国彩票“${meta.name}”票面识别助手。
请仔细识别图片中的${meta.name}彩票信息，并严格仅输出一个 JSON 对象，不要包含额外解释。

JSON 结构：
{
  "issue": "期号字符串，如 2026332 或 26332；无法识别时为 null",
  "entries": [
    ${
      meta.length === 3
        ? `// 直选示例（3个位置，每个位置是 0-9 的数字数组）：
    { "mode": "direct", "positions": [[9], [5], [7]], "multiple": 1 },
    // 组选三/组选六示例（positions 仅含1个数组）：
    { "mode": "group3", "positions": [[5, 8]], "multiple": 1 },
    { "mode": "group6", "positions": [[1, 5, 8]], "multiple": 1 }`
        : `// 排列5直选示例（5个位置，每个位置是 0-9 的数字数组）：
    { "mode": "direct", "positions": [[9], [5], [7], [1], [5]], "multiple": 1 }`
    }
  ],
  "notes": "如有模糊或不确定的数字请简要说明，否则为空字符串"
}`;
}

export function parseDigitOcrResponse(
  rawText: string,
  lotteryType: DigitLotteryType,
): {
  issue: string | null;
  entries: DigitTicketEntry[];
  notes: string;
  warnings: string[];
} {
  const meta = DIGIT_GAME_META[lotteryType];
  const warnings: string[] = [];
  let parsed: RawOcrPayload;
  try {
    parsed = JSON.parse(extractJsonString(rawText)) as RawOcrPayload;
  } catch {
    throw new Error('视觉模型返回结果无法解析为 JSON');
  }

  const issue = normalizeIssue(parsed.issue);
  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim() : '';
  const entries: DigitTicketEntry[] = [];

  if (!Array.isArray(parsed.entries)) {
    warnings.push(`未在识别结果中找到${meta.name}号码列表`);
    return { issue, entries, notes, warnings };
  }

  parsed.entries.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const rawMult = Number(item.multiple ?? 1);
    const multiple = Number.isInteger(rawMult) && rawMult >= 1 && rawMult <= 99 ? rawMult : 1;

    const rawMode = String(item.mode ?? 'direct').toLowerCase();
    const mode: DigitPlayMode =
      meta.supportsGroup && (rawMode === 'group3' || rawMode === 'group6') ? rawMode : 'direct';

    let positions: number[][] = [];
    if (Array.isArray(item.positions)) {
      positions = item.positions.map((p) =>
        Array.isArray(p) ? toIntArray(p) : toIntArray([p]),
      );
    } else if (Array.isArray(item.digits)) {
      const ds = item.digits.map((d) => Number(String(d).trim())).filter((n) => Number.isInteger(n) && n >= 0 && n <= 9);
      positions = mode === 'direct' ? ds.map((d) => [d]) : [Array.from(new Set(ds)).sort((a, b) => a - b)];
    }

    const entry: DigitTicketEntry = { lotteryType, mode, positions, multiple };
    const err = validateDigitTicket(entry);
    if (err) {
      warnings.push(`第 ${idx + 1} 注识别异常（${err}），已跳过`);
      return;
    }
    entries.push(entry);
  });

  return { issue, entries, notes, warnings };
}

export async function recognizeDigitTicketImage(
  ai: Ai,
  settings: InternalSettings,
  lotteryType: DigitLotteryType,
  imageBytes: Uint8Array,
  mimeType: string,
): Promise<DigitOcrResult> {
  const meta = DIGIT_GAME_META[lotteryType];
  const hasExternal = Boolean(
    settings.externalApiBaseUrl && settings.externalApiKey && settings.externalApiModel,
  );

  type Engine = 'workers_ai' | 'external';
  let plan: Engine[] = [];

  if (!hasExternal) {
    if (settings.ocrPriority === 'external_only') {
      throw new Error('当前设置为“仅使用外部 API”，但尚未完整配置外部 API 参数');
    }
    plan = ['workers_ai'];
  } else {
    switch (settings.ocrPriority) {
      case 'external_first':
        plan = ['external', 'workers_ai'];
        break;
      case 'workers_ai_only':
        plan = ['workers_ai'];
        break;
      case 'external_only':
        plan = ['external'];
        break;
      case 'workers_ai_first':
      default:
        plan = ['workers_ai', 'external'];
        break;
    }
  }

  const systemPrompt = buildDigitOcrPrompt(lotteryType);
  const userPrompt = `请识别这张${meta.name}彩票票面的期号、玩法、倍数和全部数字号码，并严格返回 JSON。`;
  const errors: string[] = [];

  for (let i = 0; i < plan.length; i++) {
    const engine = plan[i];
    try {
      const rawText =
        engine === 'workers_ai'
          ? await runWorkersAiOcr(ai, settings.workersAiModel, imageBytes, mimeType, systemPrompt, userPrompt)
          : await runExternalVisionOcr(settings, imageBytes, mimeType, systemPrompt, userPrompt);

      const parsed = parseDigitOcrResponse(rawText, lotteryType);
      if (parsed.entries.length === 0 && i < plan.length - 1) {
        errors.push(`${engine} 未识别出有效${meta.name}号码，已自动回退`);
        continue;
      }

      return {
        ...parsed,
        warnings: [...errors, ...parsed.warnings],
        engineUsed: engine,
        fallbackUsed: i > 0,
      };
    } catch (err) {
      errors.push(`${engine} 识别失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(errors.join('；'));
}

export interface ExtOcrResult {
  issue: string | null;
  entries: ExtTicketEntry[];
  notes: string;
  warnings: string[];
  engineUsed: 'workers_ai' | 'external';
  fallbackUsed: boolean;
}

function buildExtOcrPrompt(lotteryType: ExtLotteryType): string {
  const meta = EXT_GAME_META[lotteryType];
  const example =
    lotteryType === 'kl8'
      ? `{ "pick": 5, "numbers": [4, 7, 17, 21, 22], "multiple": 1 }`
      : lotteryType === 'qlc'
        ? `{ "numbers": [1, 3, 4, 15, 18, 28, 30], "multiple": 1 }`
        : `{ "positions": [[6], [9], [9], [3], [9], [1], [14]], "multiple": 1 }`;

  return `你是一个专业的中国彩票“${meta.name}”票面识别助手。
请仔细识别图片中的${meta.name}彩票信息，并严格仅输出一个 JSON 对象，不要包含额外解释。

JSON 结构：
{
  "issue": "期号字符串，如 2026332 或 26142；无法识别时为 null",
  "entries": [
    ${example}
  ],
  "notes": "如有模糊或不确定的数字请简要说明，否则为空字符串"
}`;
}

export function parseExtOcrResponse(
  rawText: string,
  lotteryType: ExtLotteryType,
): {
  issue: string | null;
  entries: ExtTicketEntry[];
  notes: string;
  warnings: string[];
} {
  const meta = EXT_GAME_META[lotteryType];
  const warnings: string[] = [];
  let parsed: RawOcrPayload;
  try {
    parsed = JSON.parse(extractJsonString(rawText)) as RawOcrPayload;
  } catch {
    throw new Error('视觉模型返回结果无法解析为 JSON');
  }

  const issue = normalizeIssue(parsed.issue);
  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim() : '';
  const entries: ExtTicketEntry[] = [];

  if (!Array.isArray(parsed.entries)) {
    warnings.push(`未在识别结果中找到${meta.name}号码列表`);
    return { issue, entries, notes, warnings };
  }

  parsed.entries.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const rawMult = Number(item.multiple ?? 1);
    const multiple = Number.isInteger(rawMult) && rawMult >= 1 && rawMult <= 99 ? rawMult : 1;

    let entry: ExtTicketEntry;
    if (lotteryType === 'kl8') {
      const numbers = toIntArray(item.numbers);
      const rawPick = Number(item.pick ?? Math.min(numbers.length, 10));
      const pick = Number.isInteger(rawPick) && rawPick >= 1 && rawPick <= 10 ? rawPick : 5;
      entry = { lotteryType: 'kl8', pick, numbers, multiple };
    } else if (lotteryType === 'qlc') {
      const numbers = toIntArray(item.numbers);
      entry = { lotteryType: 'qlc', numbers, multiple };
    } else {
      let positions: number[][] = [];
      if (Array.isArray(item.positions)) {
        positions = item.positions.map((p) => (Array.isArray(p) ? toIntArray(p) : toIntArray([p])));
      } else if (Array.isArray(item.numbers)) {
        positions = item.numbers.map((n) => toIntArray([n]));
      }
      entry = { lotteryType: 'qxc', positions, multiple };
    }

    const err = validateExtTicket(entry);
    if (err) {
      warnings.push(`第 ${idx + 1} 注识别异常（${err}），已跳过`);
      return;
    }
    entries.push(entry);
  });

  return { issue, entries, notes, warnings };
}

export async function recognizeExtTicketImage(
  ai: Ai,
  settings: InternalSettings,
  lotteryType: ExtLotteryType,
  imageBytes: Uint8Array,
  mimeType: string,
): Promise<ExtOcrResult> {
  const meta = EXT_GAME_META[lotteryType];
  const hasExternal = Boolean(
    settings.externalApiBaseUrl && settings.externalApiKey && settings.externalApiModel,
  );

  type Engine = 'workers_ai' | 'external';
  let plan: Engine[] = [];

  if (!hasExternal) {
    if (settings.ocrPriority === 'external_only') {
      throw new Error('当前设置为“仅使用外部 API”，但尚未完整配置外部 API 参数');
    }
    plan = ['workers_ai'];
  } else {
    switch (settings.ocrPriority) {
      case 'external_first':
        plan = ['external', 'workers_ai'];
        break;
      case 'workers_ai_only':
        plan = ['workers_ai'];
        break;
      case 'external_only':
        plan = ['external'];
        break;
      case 'workers_ai_first':
      default:
        plan = ['workers_ai', 'external'];
        break;
    }
  }

  const systemPrompt = buildExtOcrPrompt(lotteryType);
  const userPrompt = `请识别这张${meta.name}彩票票面的期号、玩法、倍数和全部号码，并严格返回 JSON。`;
  const errors: string[] = [];

  for (let i = 0; i < plan.length; i++) {
    const engine = plan[i];
    try {
      const rawText =
        engine === 'workers_ai'
          ? await runWorkersAiOcr(ai, settings.workersAiModel, imageBytes, mimeType, systemPrompt, userPrompt)
          : await runExternalVisionOcr(settings, imageBytes, mimeType, systemPrompt, userPrompt);

      const parsed = parseExtOcrResponse(rawText, lotteryType);
      if (parsed.entries.length === 0 && i < plan.length - 1) {
        errors.push(`${engine} 未识别出有效${meta.name}号码，已自动回退`);
        continue;
      }

      return {
        ...parsed,
        warnings: [...errors, ...parsed.warnings],
        engineUsed: engine,
        fallbackUsed: i > 0,
      };
    } catch (err) {
      errors.push(`${engine} 识别失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(errors.join('；'));
}

/**
 * 提交 Meta Llama 等模型在 Cloudflare Workers AI 首次使用所需的 'agree' 协议确认
 */
export async function agreeWorkersAiLicense(
  ai: Ai,
  model: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    await (ai as unknown as {
      run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
    }).run(model, { prompt: 'agree' });
    return { ok: true, message: `已成功为模型 ${model} 提交协议确认（agree），现在可以正常使用拍照识图` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // 某些情况下提交 agree 后模型可能返回空文本或提示已同意
    if (/agreed|accepted|thank/i.test(msg)) {
      return { ok: true, message: `模型 ${model} 协议已确认完成` };
    }
    return { ok: false, message: `提交协议失败：${msg}` };
  }
}
