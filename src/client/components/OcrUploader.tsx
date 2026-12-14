import { Camera, Loader2, Lock, Sparkles, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DIGIT_GAME_META } from '../../shared/digits';
import { EXT_GAME_META } from '../../shared/ext-games';
import type {
  DigitLotteryType,
  DigitOcrResult,
  DltOcrResult,
  ExtLotteryType,
  ExtOcrResult,
  LotteryType,
  OcrQuotaStatus,
  OcrResult,
} from '../../shared/types';
import {
  fetchOcrQuota,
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
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [quota, setQuota] = useState<OcrQuotaStatus | null>(null);
  const [lastSummary, setLastSummary] = useState<{
    engineUsed: 'workers_ai' | 'external';
    fallbackUsed: boolean;
    issue: string | null;
    count: number;
    notes: string;
    warnings: string[];
  } | null>(null);

  const refreshQuota = useCallback(() => {
    fetchOcrQuota()
      .then((q) => setQuota(q))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshQuota();
  }, [authenticated, refreshQuota]);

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
      refreshQuota();
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败，请稍后重试');
      refreshQuota();
    } finally {
      setLoading(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const guestClosed = quota && !quota.isAdmin && quota.guestDailyLimit <= 0;
  const guestExhausted = quota && !quota.isAdmin && quota.guestDailyLimit > 0 && quota.remaining === 0;

  if (guestClosed) {
    return (
      <div className="rounded-xl border border-dashed border-[#D4DAE3] bg-[#FAFBFC] p-8 text-center space-y-3">
        <div className="w-11 h-11 mx-auto rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-bold text-[15px] text-[#111827]">当前未开放游客拍照识图</h3>
        <p className="text-[14px] text-[#4B5563] max-w-md mx-auto">
          管理员已将游客每日额度设为 0，请登录管理员密码后使用拍照识图。
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] text-white text-[14px] font-semibold hover:bg-slate-800 cursor-pointer"
        >
          登录管理员模式
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 配额状态条 */}
      {quota && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] px-3.5 py-2.5 rounded-xl bg-[#FAFBFC] border border-[#E2E6ED]">
          {quota.isAdmin ? (
            <span className="font-medium text-emerald-800">
              管理员模式 · 拍照识图不限次数（当前游客限额：{quota.guestDailyLimit} 次/IP/天）
            </span>
          ) : (
            <span className="text-[#4B5563]">
              今日免费拍照识图剩余{' '}
              <strong className={guestExhausted ? 'text-[#C81E1E]' : 'text-[#111827]'}>
                {quota.remaining} / {quota.guestDailyLimit}
              </strong>{' '}
              次（北京时间零点重置）
            </span>
          )}
          {!quota.isAdmin && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-[13px] font-medium text-[#111827] hover:underline cursor-pointer"
            >
              管理员登录（不限次）
            </button>
          )}
        </div>
      )}

      <div
        onClick={() => !loading && !guestExhausted && galleryInputRef.current?.click()}
        className={`relative rounded-xl border-2 border-dashed p-6 text-center motion-snappy ${
          loading
            ? 'border-[#E2E6ED] bg-[#FAFBFC] cursor-wait'
            : guestExhausted
              ? 'border-[#E2E6ED] bg-[#FAFBFC] opacity-60 cursor-not-allowed'
              : 'border-[#D4DAE3] hover:border-[#C81E1E] hover:bg-red-50/20 cursor-pointer'
        }`}
      >
        {/* 相册 / 文件选择器（不带 capture，手机上可自由选相册或拍照） */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          disabled={loading || Boolean(guestExhausted)}
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />
        {/* 快捷直达后置相机 */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={loading || Boolean(guestExhausted)}
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />

        {loading ? (
          <div className="py-4 space-y-2">
            <Loader2 className="w-8 h-8 mx-auto text-[#C81E1E] animate-spin" />
            <p className="text-[15px] font-semibold text-[#111827]">正在识别{lotteryLabel}彩票号码，请稍候...</p>
            <p className="text-[13px] text-[#4B5563]">已自动按设置优先级路由视觉模型</p>
          </div>
        ) : guestExhausted ? (
          <div className="py-4 space-y-2">
            <Lock className="w-7 h-7 mx-auto text-[#4B5563]" />
            <p className="text-[15px] font-semibold text-[#111827]">今日免费识图次数已用完</p>
            <p className="text-[13px] text-[#4B5563]">
              请明天零点后再试，或切换到「手动选号与粘贴」免费核对。
            </p>
          </div>
        ) : (
          <div className="py-3 space-y-3">
            <p className="text-[15px] font-semibold text-[#111827]">上传或拍摄{lotteryLabel}彩票图片</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  galleryInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] text-white text-[14px] font-semibold hover:bg-slate-800 motion-snappy cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                从相册选择
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cameraInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D4DAE3] bg-white text-[#111827] text-[14px] font-semibold hover:bg-[#F6F7F9] motion-snappy cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                直接拍照
              </button>
            </div>
            <p className="text-[13px] text-[#4B5563]">
              支持单式、复式、胆拖{lotteryType === 'dlt' ? '、追加' : ''}及多注票面；识别结果将自动填入右侧核对单
            </p>
          </div>
        )}
      </div>

      {previewUrl && (
        <div className="flex items-start gap-3 rounded-xl bg-[#FAFBFC] border border-[#E2E6ED] p-3.5 overflow-hidden">
          <img
            src={previewUrl}
            alt="已上传彩票预览"
            className="w-20 h-20 object-cover rounded-lg border border-[#E2E6ED] shrink-0"
          />
          <div className="text-[13px] space-y-1.5 flex-1 min-w-0 break-words">
            {lastSummary && (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                    <Sparkles className="w-3.5 h-3.5" />
                    引擎：{lastSummary.engineUsed === 'workers_ai' ? 'Cloudflare Workers AI' : '外部视觉 API'}
                  </span>
                  {lastSummary.fallbackUsed && (
                    <span className="text-amber-700 font-medium">· 已自动回退</span>
                  )}
                  {lastSummary.issue && (
                    <span className="text-[#1D4ED8] font-medium">· 期号 {lastSummary.issue}</span>
                  )}
                </div>
                <p className="text-[#4B5563]">
                  成功解析 <strong className="text-[#111827]">{lastSummary.count}</strong> 组{lotteryLabel}号码，请对照原票核对无误后再算奖。
                </p>
                {lastSummary.notes && <p className="text-[#4B5563]">模型备注：{lastSummary.notes}</p>}
                {lastSummary.warnings.length > 0 && (
                  <ul className="text-amber-800 list-disc pl-4 space-y-0.5">
                    {lastSummary.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {error && (
              <div className="space-y-1.5">
                <p className="text-[#C81E1E] font-medium break-all">{error}</p>
                {error.includes('5016') && (
                  <p className="text-[#111827] bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                    提示：首次使用 Meta Llama 视觉模型需同意官方协议。请管理员打开右上角
                    <strong>「设置 → 识图（OCR）双引擎」</strong>，点击
                    <strong>「一键同意 Meta 模型协议」</strong>即可永久解决！
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
