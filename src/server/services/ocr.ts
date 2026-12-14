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

const OCR_SYSTEM_PROMPT = `你是中国福利彩票“双色球”票面识别助手。请从上到下逐行识别图片中的每一注号码，严禁漏行或只输出第一行！仅输出严格合法的 JSON（不要包含注释、尾逗号或多余文字）。

多注输出格式示例：
{"issue":"2026001","entries":[{"type":"single","reds":[1,5,12,18,25,31],"blue":8,"multiple":1},{"type":"single","reds":[2,6,11,19,24,30],"blue":12,"multiple":1}],"notes":""}

严格规则：
1. CRITICAL: 票面通常包含多行号码（如 A、B、C、D、E 五注，或序号 1、2、3、4、5）。你必须逐行读取全部每一行，并把所有行全部放入 entries 数组中，绝对不能只返回第一行！
2. 红球范围 1-33，蓝球范围 1-16，均输出为整数。
3. 复式用 {"type":"multiple","reds":[...],"blues":[...],"multiple":1}；胆拖用 {"type":"dantuo","redDan":[...],"redTuo":[...],"blues":[...],"multiple":1}。
4. 无法识别期号时 issue 填 null，倍数未标明填 1，切勿编造号码。`;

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
  let candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidate = candidate.slice(firstBrace, lastBrace + 1);
  }
  // 容错修复：移除模型可能输出的 JS 注释和尾逗号
  return candidate
    .replace(/\/\/[^\n\r]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/,\s*([}\]])/g, '$1');
}

/**
 * 纯文本兜底提取双色球号码（兼容 A.15 21 23 26 27 31+16 x1 等常见票面行格式）
 */
function fallbackParseSsqPlainText(rawText: string): {
  issue: string | null;
  entries: TicketEntry[];
  notes: string;
  warnings: string[];
} | null {
  const issueMatch = rawText.match(/(?:开奖期|期号|第)\s*[:：]?\s*(20\d{5}|\d{5})/);
  const issue = issueMatch ? normalizeIssue(issueMatch[1]) : null;

  const entries: TicketEntry[] = [];
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // 匹配形如 "A.15 21 23 26 27 31+16 x1" 或 "15 21 23 26 27 31 | 16 2倍"
    const m = line.match(
      /(?:^|[^\d])((?:\d{1,2}[\s,，]+){5}\d{1,2})\s*[+|｜\-－:：]\s*(\d{1,2})(?:\s*(?:[xX×*]|倍)\s*(\d{1,2})|\s*(\d{1,2})\s*倍)?/,
    );
    if (!m) continue;

    const reds = (m[1].match(/\d{1,2}/g) ?? []).map(Number).sort((a, b) => a - b);
    const blue = Number(m[2]);
    const mult = Number(m[3] ?? m[4] ?? 1);
    const multiple = Number.isInteger(mult) && mult >= 1 && mult <= 99 ? mult : 1;

    const candidate: TicketEntry = { type: 'single', reds, blue, multiple };
    if (!validateTicket(candidate)) {
      entries.push(candidate);
    }
  }

  if (entries.length === 0) return null;
  return {
    issue,
    entries,
    notes: '由视觉模型文本输出自动解析，请仔细核对原票号码',
    warnings: [],
  };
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
    const fallback = fallbackParseSsqPlainText(rawText);
    if (fallback) return fallback;
    const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
    throw new Error(`视觉模型返回结果无法解析为 JSON（原始片段：${snippet || '空'}）`);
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
  userPrompt = '请从上到下逐行识别这张双色球彩票上的全部每一注号码（例如 A/B/C/D/E 全部行，不要遗漏任何一行）、期号和倍数，并严格返回完整 JSON。',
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
    max_tokens: 2048,
    temperature: 0.1,
  })) as { response?: string; choices?: Array<{ message?: { content?: string } }> };

  const rawResp =
    response?.response ??
    response?.choices?.[0]?.message?.content ??
    (typeof response === 'string' ? response : '');

  const text =
    typeof rawResp === 'string'
      ? rawResp
      : rawResp && typeof rawResp === 'object'
        ? JSON.stringify(rawResp)
        : '';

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
  userPrompt = '请从上到下逐行识别这张双色球彩票上的全部每一注号码（例如 A/B/C/D/E 全部行，不要遗漏任何一行）、期号和倍数，并严格返回完整 JSON。',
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
      max_tokens: 2048,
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

const DLT_OCR_SYSTEM_PROMPT = `你是中国体育彩票“超级大乐透”票面识别助手。请从上到下逐行识别图片中的每一注号码，严禁漏行或只输出第一行！仅输出严格合法的 JSON（不要包含注释、尾逗号或多余文字）。

多注输出格式示例：
{"issue":"2026001","entries":[{"type":"single","fronts":[1,8,15,23,31],"backs":[3,9],"multiple":1,"additional":false},{"type":"single","fronts":[2,9,16,24,32],"backs":[4,10],"multiple":1,"additional":false}],"notes":""}

严格规则：
1. CRITICAL: 票面若有多注（如 ①②③④⑤ 或 A/B/C/D/E），必须全部逐行放入 entries 数组，绝不能只输出第一行！
2. 前区范围 1-35，后区范围 1-12，全部输出为整数。
3. 票面标注“追加投注”（每注 3 元）时 additional 为 true，否则为 false。
4. 复式用 type="multiple"，胆拖用 {"type":"dantuo","frontDan":[...],"frontTuo":[...],"backDan":[...],"backTuo":[...],"multiple":1,"additional":false}。`;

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
