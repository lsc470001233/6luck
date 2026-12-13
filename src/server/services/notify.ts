import type { NotifyChannelType } from '../../shared/types';

export interface NotifyConfig {
  enabled: boolean;
  type: NotifyChannelType;
  target: string; // Bark URL / Telegram Bot Token / Webhook URL
  extra: string;  // Telegram Chat ID（或可选自定义标题前缀）
}

/**
 * 向 Bark / Telegram / 通用 Webhook 发送开奖通知
 */
export async function sendDrawNotification(
  config: NotifyConfig,
  title: string,
  content: string,
): Promise<{ ok: boolean; message: string }> {
  if (!config.target.trim()) {
    return { ok: false, message: '尚未填写推送地址或 Bot Token' };
  }

  const target = config.target.trim();

  if (config.type === 'bark') {
    const base = target.replace(/\/+$/, '');
    const res = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body: content, group: '6luck' }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return { ok: false, message: `Bark 推送失败 (HTTP ${res.status})` };
    }
    return { ok: true, message: 'Bark 推送发送成功' };
  }

  if (config.type === 'telegram') {
    const chatId = config.extra.trim();
    if (!chatId) {
      return { ok: false, message: 'Telegram 推送请填写 Chat ID' };
    }
    const url = `https://api.telegram.org/bot${encodeURIComponent(target)}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `${title}\n\n${content}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, message: `Telegram 推送失败 (HTTP ${res.status}): ${body.slice(0, 120)}` };
    }
    return { ok: true, message: 'Telegram 推送发送成功' };
  }

  // 通用 Webhook（兼容企业微信、钉钉、飞书、Server酱及自定义 n8n Webhook）
  const res = await fetch(target, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      content,
      msgtype: 'text',
      text: { content: `${title}\n${content}` },
      timestamp: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    return { ok: false, message: `Webhook 推送失败 (HTTP ${res.status})` };
  }
  return { ok: true, message: 'Webhook 推送发送成功' };
}
