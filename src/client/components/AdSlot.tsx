import { useEffect, useRef } from 'react';

interface AdSlotProps {
  slotId?: string;
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const ADSENSE_CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined)?.trim() ?? '';

let scriptInjected = false;

function ensureAdsenseScript(client: string) {
  if (scriptInjected || typeof document === 'undefined') return;
  scriptInjected = true;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  script.crossOrigin = 'anonymous';
  document.head.appendChild(script);
}

/**
 * 合规 Google AdSense 广告位组件：
 * - 未配置构建环境变量 VITE_ADSENSE_CLIENT 时完全不渲染，保持零空白占位。
 * - 配置后自动加载脚本并在安全位置展示响应式广告单元。
 */
export function AdSlot({ slotId, className = '' }: AdSlotProps) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!ADSENSE_CLIENT || !slotId || pushedRef.current) return;
    ensureAdsenseScript(ADSENSE_CLIENT);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // 忽略广告拦截器导致的异常
    }
  }, [slotId]);

  if (!ADSENSE_CLIENT || !slotId) return null;

  return (
    <div className={`rounded-2xl bg-white border border-slate-200 p-3 text-center overflow-hidden ${className}`}>
      <div className="text-[10px] text-slate-400 mb-1">广告</div>
      <ins
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
