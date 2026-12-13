import { Camera, Loader2, Lock, Sparkles, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { DIGIT_GAME_META } from '../../shared/digits';
import { EXT_GAME_META } from '../../shared/ext-games';
import type {
  DigitLotteryType,
  DigitOcrResult,
  DltOcrResult,
  ExtLotteryType,
  ExtOcrResult,
  LotteryType,
  OcrResult,
} from '../../shared/types';
import {
  ocrDigitTicketImage,
  ocrDltTicketImage,
  ocrExtTicketImage,
  ocrTicketImage,
} from '../api';

interface OcrUploaderProps {
  lotteryType: LotteryType;
  authenticated: boolean;
  onOpenSettings: () => void;
  onRecognizedSsq: (result: OcrResult) => void;
  onRecognizedDlt: (result: DltOcrResult) => void;
  onRecognizedDigit?: (result: DigitOcrResult) => void;
  onRecognizedExt?: (result: ExtOcrResult) => void;
}

export function OcrUploader({
  lotteryType,
  authenticated,
  onOpenSettings,
  onRecognizedSsq,
  onRecognizedDlt,
  onRecognizedDigit,
  onRecognizedExt,
}: OcrUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastSummary, setLastSummary] = useState<{
    engineUsed: 'workers_ai' | 'external';
    fallbackUsed: boolean;
    issue: string | null;
    count: number;
    notes: string;
    warnings: string[];
  } | null>(null);

  const isDigit = lotteryType === 'fc3d' || lotteryType === 'pl3' || lotteryType === 'pl5';
  const isExt = lotteryType === 'kl8' || lotteryType === 'qlc' || lotteryType === 'qxc';
  const lotteryLabel = isExt
    ? EXT_GAME_META[lotteryType as ExtLotteryType].name
    : isDigit
      ? DIGIT_GAME_META[lotteryType as DigitLotteryType].name
      : lotteryType === 'dlt'
        ? '超级大乐透'
        : '双色球';

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setLastSummary(null);

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));

    setLoading(true);
    try {
      if (isExt) {
        const res = await ocrExtTicketImage(file, lotteryType as ExtLotteryType);
        setLastSummary({
          engineUsed: res.engineUsed,
          fallbackUsed: res.fallbackUsed,
          issue: res.issue,
          count: res.entries.length,
          notes: res.notes,
          warnings: res.warnings,
        });
        onRecognizedExt?.(res);
      } else if (isDigit) {
        const res = await ocrDigitTicketImage(file, lotteryType as DigitLotteryType);
        setLastSummary({
          engineUsed: res.engineUsed,
          fallbackUsed: res.fallbackUsed,
          issue: res.issue,
          count: res.entries.length,
          notes: res.notes,
          warnings: res.warnings,
        });
        onRecognizedDigit?.(res);
      } else if (lotteryType === 'dlt') {
        const res = await ocrDltTicketImage(file);
        setLastSummary({
          engineUsed: res.engineUsed,
          fallbackUsed: res.fallbackUsed,
          issue: res.issue,
          count: res.entries.length,
          notes: res.notes,
          warnings: res.warnings,
        });
        onRecognizedDlt(res);
      } else {
        const res = await ocrTicketImage(file);
        setLastSummary({
          engineUsed: res.engineUsed,
          fallbackUsed: res.fallbackUsed,
          issue: res.issue,
          count: res.entries.length,
          notes: res.notes,
          warnings: res.warnings,
        });
        onRecognizedSsq(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败，请稍后重试');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (!authenticated) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-3">
        <div className="w-11 h-11 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-semibold text-slate-800">拍照识图需验证管理密码</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          为防止他人盗刷 Cloudflare Workers AI 或外部视觉模型额度，图片识别功能需先登录管理密码。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
        >
          输入管理密码解锁
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        onClick={() => !loading && fileInputRef.current?.click()}
        className={`relative rounded-xl border-2 border-dashed p-6 text-center transition ${
          loading
            ? 'border-slate-200 bg-slate-50 cursor-wait'
            : 'border-slate-300 hover:border-red-400 hover:bg-red-50/30 cursor-pointer'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />

        {loading ? (
          <div className="py-4 space-y-2">
            <Loader2 className="w-8 h-8 mx-auto text-red-600 animate-spin" />
            <p className="text-sm font-medium text-slate-700">正在识别{lotteryLabel}彩票号码，请稍候...</p>
            <p className="text-xs text-slate-500">已自动按设置优先级路由视觉模型</p>
          </div>
        ) : (
          <div className="py-3 space-y-2.5">
            <div className="flex justify-center gap-2 text-red-600">
              <Camera className="w-7 h-7" />
              <Upload className="w-7 h-7" />
            </div>
            <p className="text-sm font-medium text-slate-800">点击拍照或选择{lotteryLabel}彩票图片</p>
            <p className="text-xs text-slate-500">
              支持单式、复式、胆拖{lotteryType === 'dlt' ? '、追加' : ''}及多注票面；识别结果将自动填入下方列表供您人工核对
            </p>
          </div>
        )}
      </div>

      {previewUrl && (
        <div className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
          <img
            src={previewUrl}
            alt="已上传彩票预览"
            className="w-20 h-20 object-cover rounded-lg border border-slate-200 shrink-0"
          />
          <div className="text-xs space-y-1.5 flex-1 min-w-0">
            {lastSummary && (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                    <Sparkles className="w-3 h-3" />
                    引擎：{lastSummary.engineUsed === 'workers_ai' ? 'Cloudflare Workers AI' : '外部视觉 API'}
                  </span>
                  {lastSummary.fallbackUsed && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      已自动回退
                    </span>
                  )}
                  {lastSummary.issue && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      识别期号：{lastSummary.issue}
                    </span>
                  )}
                </div>
                <p className="text-slate-600">
                  成功解析 <strong>{lastSummary.count}</strong> 组{lotteryLabel}号码，请务必对照原票核对无误后再算奖。
                </p>
                {lastSummary.notes && <p className="text-slate-500">模型备注：{lastSummary.notes}</p>}
                {lastSummary.warnings.length > 0 && (
                  <ul className="text-amber-700 list-disc pl-4 space-y-0.5">
                    {lastSummary.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {error && <p className="text-red-600 font-medium">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
