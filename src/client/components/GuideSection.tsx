import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

const SCHEDULE_ROWS = [
  { game: '双色球（福彩）', days: '每周二、四、日 21:15', rule: '6 红 (01–33) + 1 蓝 (01–16)', prob: '约 1 / 17,721,088' },
  { game: '超级大乐透（体彩）', days: '每周一、三、六 21:25', rule: '5 前 (01–35) + 2 后 (01–12)，支持追加', prob: '约 1 / 21,425,712' },
  { game: '福彩 3D / 排列 3', days: '每日 21:15–21:25', rule: '3 位数字 (0–9)，直选 1040 / 组三 346 / 组六 173', prob: '直选 1 / 1,000' },
  { game: '体彩排列 5', days: '每日 21:25', rule: '5 位数字 (0–9)，直选固定奖 100,000 元', prob: '1 / 100,000' },
  { game: '福彩快乐 8', days: '每日 21:30', rule: '01–80 开出 20 球，选一至选十（含选七–十中 0 安慰奖）', prob: '选十中十 约 1 / 8,911,711' },
  { game: '福彩七乐彩', days: '每周一、三、五 21:15', rule: '01–30 选 7 球，开出 7 基本号 + 1 特别号', prob: '约 1 / 2,035,800' },
  { game: '体彩七星彩', days: '每周二、五、日 21:25', rule: '前 6 位 0–9 + 第 7 位 0–14，按位对号', prob: '1 / 15,000,000' },
];

export function GuideSection() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/70 transition cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-slate-700" />
          <span className="font-semibold text-sm text-slate-800">
            全国数字彩开奖时间、中奖概率与个税兑奖科普
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="px-5 pb-6 pt-2 border-t border-slate-100 space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div>
            <h3 className="font-semibold text-slate-800 mb-2">一、8 大全国联销数字彩速查表</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">彩种</th>
                    <th className="px-3 py-2">开奖时间（北京时间）</th>
                    <th className="px-3 py-2">核心玩法规则</th>
                    <th className="px-3 py-2">头奖理论概率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {SCHEDULE_ROWS.map((r) => (
                    <tr key={r.game}>
                      <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap">{r.game}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.days}</td>
                      <td className="px-3 py-2">{r.rule}</td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{r.prob}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <h4 className="font-semibold text-slate-800">二、偶然所得税计算规则</h4>
              <p>
                依据财政部与税务总局现行公告，购买中国福利彩票与体育彩票，<strong>一次中奖收入（按单注中奖金额判定）不超过 10,000 元的暂免征收个人所得税</strong>；单注超过 10,000 元的，全额按 <strong>20%</strong> 税率缴纳偶然所得税。
              </p>
              <p className="text-xs text-slate-500">
                示例：双色球三等奖单注 3,000 元，倍投 10 倍共中 30,000 元，因单注未超 1 万元，依然免税；体彩排列 5 单注 100,000 元，需扣缴 20,000 元个税，税后实得 80,000 元。
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <h4 className="font-semibold text-slate-800">三、兑奖期限与理性购彩提示</h4>
              <p>
                中奖彩票自开奖之日起 <strong>60 个自然日内</strong> 有效（最后一日遇法定节假日顺延至节后第一个工作日），逾期未兑奖视为弃奖，奖金纳入彩票公益金。
              </p>
              <p className="text-xs text-slate-500">
                本工具仅提供公益彩票公开开奖数据查询与数学算奖辅助，不提供任何形式的购彩或代购服务；请量力而行，理性购彩。
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
