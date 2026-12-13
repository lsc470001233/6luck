import { FileCheck2, X } from 'lucide-react';

export type LegalDocType = 'privacy' | 'disclaimer' | 'about' | null;

interface LegalModalProps {
  doc: LegalDocType;
  onClose: () => void;
}

export function LegalModal({ doc, onClose }: LegalModalProps) {
  if (!doc) return null;

  const title =
    doc === 'privacy' ? '隐私政策（Privacy Policy）' : doc === 'disclaimer' ? '免责声明' : '关于 6luck';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <FileCheck2 className="w-5 h-5 text-slate-700" />
            {title}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto space-y-3 text-sm text-slate-600 leading-relaxed">
          {doc === 'privacy' && (
            <>
              <p>欢迎使用 6luck（以下简称“本站”）。我们高度重视您的隐私与数据安全：</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>号码与图片隐私</strong>：您手动输入的号码仅用于当次算奖计算，本站不会记录或追踪普通访客的个人投注号码。您上传的彩票图片仅在内存中实时传输至视觉模型完成文字提取，<strong>不会在服务器或数据库中持久化保存原图</strong>。
                </li>
                <li>
                  <strong>Cookie 与会话</strong>：本站仅在管理员登录时写入必要的 <code>HttpOnly</code> 会话 Cookie，用于保护管理接口与识图额度。
                </li>
                <li>
                  <strong>第三方广告与统计（Google AdSense）</strong>：本站未来可能接入 Google AdSense 展示合规广告。第三方广告商可能使用 Cookie 或网络信标依据您的访问记录展示相关广告，您可随时通过 Google 广告设置管理或停用个性化广告。
                </li>
              </ul>
            </>
          )}

          {doc === 'disclaimer' && (
            <>
              <p>使用本站提供的开奖查询、拍照识图与算奖服务前，请仔细阅读以下声明：</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  本站所展示的开奖号码、奖池及奖金数据均拉取自中国福利彩票、中国体育彩票及相关公开渠道，力求准确但可能存在网络延迟或上游格式变动，<strong>最终开奖与兑奖结果请以中国福利彩票发行管理中心及国家体育总局体育彩票管理中心官方公告为准</strong>。
                </li>
                <li>
                  AI 拍照识图受光线、折叠、模糊等因素影响可能存在个别数字识别偏差，请务必在核对列表中对照纸质彩票逐项确认后再执行算奖。
                </li>
                <li>
                  本站仅提供纯公益信息查询与数学计算工具，<strong>不销售、不代购任何彩票，不提供任何形式的收费预测或博彩服务</strong>。
                </li>
              </ul>
            </>
          )}

          {doc === 'about' && (
            <>
              <p>
                <strong>6luck</strong> 是一个运行在 Cloudflare Workers 边缘网络上的轻量级中国数字彩票开奖与查奖工具，覆盖双色球、超级大乐透、福彩 3D、排列 3、排列 5、快乐 8、七乐彩与七星彩 8 大全国联销数字彩种。
              </p>
              <p>
                项目坚持简洁无弹窗的设计理念，采用组合数学公式精确计算单式、复式、胆拖与追加投注的税前/税后金额，并结合视觉大模型提升纸质票核对效率。
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
