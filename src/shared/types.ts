export type LotteryType = 'ssq' | 'dlt' | 'fc3d' | 'pl3' | 'pl5' | 'kl8' | 'qlc' | 'qxc';
export type DigitLotteryType = 'fc3d' | 'pl3' | 'pl5';
export type ExtLotteryType = 'kl8' | 'qlc' | 'qxc';

export interface DrawRecord {
  issue: string;
  drawDate: string;
  redBalls: number[];
  blueBall: number;
  prize1Count: number;
  prize1Amount: number;
  prize2Count: number;
  prize2Amount: number;
  prize3Count: number;
  sales: number;
  poolMoney: number;
  source: string;
  updatedAt: string;
}

export type TicketType = 'single' | 'multiple' | 'dantuo';

export interface SingleTicket {
  type: 'single';
  reds: number[];
  blue: number;
  multiple: number;
}

export interface MultipleTicket {
  type: 'multiple';
  reds: number[];
  blues: number[];
  multiple: number;
}

export interface DantuoTicket {
  type: 'dantuo';
  redDan: number[];
  redTuo: number[];
  blues: number[];
  multiple: number;
}

export type TicketEntry = SingleTicket | MultipleTicket | DantuoTicket;

export type PrizeLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface PrizeTierSummary {
  level: PrizeLevel;
  label: string;
  baseCount: number;       // 单倍命中注数
  totalCount: number;      // 乘以倍数后的总中奖注数
  unitPrize: number;       // 单注税前奖金（元）
  unitTax: number;         // 单注个税（元）
  unitAfterTax: number;    // 单注税后奖金（元）
  grossAmount: number;     // 税前小计（元）
  taxAmount: number;       // 应扣个税小计（元）
  netAmount: number;       // 税后实得小计（元）
  isFloating: boolean;     // 是否为浮动奖（一/二等奖）
}

export interface EntryCheckResult {
  entry: TicketEntry;
  bets: number;            // 单倍注数
  cost: number;            // 本条投入金额（bets * 2 * multiple）
  hitReds: number[];       // 命中的红球
  hitRedDan: number[];     // 胆拖时命中的红胆
  hitBlues: number[];      // 命中的蓝球
  tiers: PrizeTierSummary[];
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
}

export interface CheckSummary {
  draw: DrawRecord;
  entries: EntryCheckResult[];
  aggregatedTiers: PrizeTierSummary[];
  totalBets: number;
  totalCost: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
  floatingPrizeMissing: boolean; // 若中一/二等奖但当期浮动奖金为 0 时提示
}

export type OcrPriority =
  | 'workers_ai_first'
  | 'external_first'
  | 'workers_ai_only'
  | 'external_only';

export type SyncSourcePriority =
  | 'cwl_first'
  | '500_first'
  | 'custom_first'
  | 'cwl_only'
  | '500_only'
  | 'custom_only';

export type DltSyncSourcePriority =
  | 'sporttery_first'
  | '500_first'
  | 'custom_first'
  | 'sporttery_only'
  | '500_only'
  | 'custom_only';

export type NotifyChannelType = 'bark' | 'telegram' | 'webhook';

export interface PublicSettings {
  ocrPriority: OcrPriority;
  workersAiModel: string;
  externalApiBaseUrl: string;
  externalApiModel: string;
  hasExternalApiKey: boolean;
  externalApiKeyMasked: string;
  syncEnabled: boolean;
  syncSourcePriority: SyncSourcePriority;
  syncCwlUrl: string;
  syncBackup500Url: string;
  syncCustomUrl: string;
  syncDays: number[];         // 北京时间星期：0=周日, 1=周一 ... 6=周六
  syncTimes: string[];        // 北京时间 HH:MM 列表，如 ["21:30", "22:00", "22:30"]
  syncFetchCount: number;     // 每次定时拉取期数 1..100
  lastAutoSyncAt: string;
  lastAutoSyncStatus: string;
  dltSyncEnabled: boolean;
  dltSyncSourcePriority: DltSyncSourcePriority;
  dltSyncSportteryUrl: string;
  dltSyncBackup500Url: string;
  dltSyncCustomUrl: string;
  dltSyncDays: number[];
  dltSyncTimes: string[];
  dltLastAutoSyncAt: string;
  dltLastAutoSyncStatus: string;
  digitSyncEnabled: boolean;
  digitSyncTimes: string[];
  digitLastAutoSyncAt: string;
  digitLastAutoSyncStatus: string;
  notifyEnabled: boolean;
  notifyType: NotifyChannelType;
  hasNotifyTarget: boolean;
  notifyTargetMasked: string;
  notifyExtra: string;
  guestOcrDailyLimit: number;
  updatedAt: string;
}

export interface OcrQuotaStatus {
  isAdmin: boolean;
  guestDailyLimit: number;
  used: number;
  remaining: number | null; // null 表示管理员不限次数
  allowed: boolean;
}

export interface OcrResult {
  issue: string | null;
  entries: TicketEntry[];
  notes: string;
  warnings: string[];
  engineUsed: 'workers_ai' | 'external';
  fallbackUsed: boolean;
}

// ==================== 超级大乐透（DLT）类型 ====================

export interface DltDrawRecord {
  issue: string;
  drawDate: string;
  frontBalls: number[];       // 5 个前区号码 1..35
  backBalls: number[];        // 2 个后区号码 1..12
  prize1Count: number;
  prize1Amount: number;
  prize1AddCount: number;
  prize1AddAmount: number;
  prize2Count: number;
  prize2Amount: number;
  prize2AddCount: number;
  prize2AddAmount: number;
  fixedPrizes: Record<3 | 4 | 5 | 6 | 7, number>;
  sales: number;
  poolMoney: number;
  source: string;
  updatedAt: string;
}

export interface DltSingleTicket {
  type: 'single';
  fronts: number[];           // 5 个前区
  backs: number[];            // 2 个后区
  multiple: number;
  additional: boolean;        // 是否追加投注（+1元/注）
}

export interface DltMultipleTicket {
  type: 'multiple';
  fronts: number[];           // 5..18 个前区
  backs: number[];            // 2..12 个后区
  multiple: number;
  additional: boolean;
}

export interface DltDantuoTicket {
  type: 'dantuo';
  frontDan: number[];         // 1..4 个前区胆码
  frontTuo: number[];         // 前区拖码（胆+拖 >= 6 且 <= 18）
  backDan: number[];          // 0..1 个后区胆码
  backTuo: number[];          // 后区拖码（胆+拖 >= 2 且 <= 12）
  multiple: number;
  additional: boolean;
}

export type DltTicketEntry = DltSingleTicket | DltMultipleTicket | DltDantuoTicket;

export type DltPrizeLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface DltPrizeTierSummary {
  level: DltPrizeLevel;
  label: string;
  baseCount: number;
  totalCount: number;
  unitBasePrize: number;      // 基本单注奖金
  unitAddPrize: number;       // 追加单注奖金（仅一/二等奖且追加时 > 0）
  unitTotalPrize: number;     // 单注合计税前奖金
  unitTax: number;            // 单注个税（合计超 10000 按 20%）
  unitAfterTax: number;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
  isFloating: boolean;
}

export interface DltEntryCheckResult {
  entry: DltTicketEntry;
  bets: number;
  cost: number;
  hitFronts: number[];
  hitFrontDan: number[];
  hitBacks: number[];
  hitBackDan: number[];
  tiers: DltPrizeTierSummary[];
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
}

export interface DltCheckSummary {
  draw: DltDrawRecord;
  entries: DltEntryCheckResult[];
  aggregatedTiers: DltPrizeTierSummary[];
  totalBets: number;
  totalCost: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
  floatingPrizeMissing: boolean;
}

export interface DltOcrResult {
  issue: string | null;
  entries: DltTicketEntry[];
  notes: string;
  warnings: string[];
  engineUsed: 'workers_ai' | 'external';
  fallbackUsed: boolean;
}

// ==================== 每日数字彩（福彩3D / 排列3 / 排列5）类型 ====================

export interface DigitDrawRecord {
  lotteryType: DigitLotteryType;
  issue: string;
  drawDate: string;
  digits: number[];          // 3 位（fc3d/pl3）或 5 位（pl5），每位 0..9
  sales: number;
  source: string;
  updatedAt: string;
}

export type DigitPlayMode = 'direct' | 'group3' | 'group6';

export interface DigitTicketEntry {
  lotteryType: DigitLotteryType;
  mode: DigitPlayMode;
  /**
   * direct 模式：按位二维数组（3 位或 5 位），每位 1..10 个 0..9 数字，例如 [[9], [5,6], [7]]
   * group3 / group6 模式（仅 fc3d/pl3）：positions[0] 存放所选数字集合（0..9 去重），
   *   - group3：选 2..10 个数字，注数 = n*(n-1)（每位出现两次/一次组合），单注 346 元
   *   - group6：选 3..10 个数字，注数 = C(n,3)，单注 173 元
   */
  positions: number[][];
  multiple: number;
}

export interface DigitEntryCheckResult {
  entry: DigitTicketEntry;
  bets: number;
  cost: number;
  prizeLabel: string;
  winCount: number;          // 总中奖注数（含倍数）
  unitPrize: number;
  unitTax: number;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
  isWinner: boolean;
}

export interface DigitCheckSummary {
  draw: DigitDrawRecord;
  entries: DigitEntryCheckResult[];
  totalBets: number;
  totalCost: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
}

export interface DigitOcrResult {
  issue: string | null;
  entries: DigitTicketEntry[];
  notes: string;
  warnings: string[];
  engineUsed: 'workers_ai' | 'external';
  fallbackUsed: boolean;
}

// ==================== 扩展数字彩（快乐8 / 七乐彩 / 七星彩）类型 ====================

export interface ExtDrawRecord {
  lotteryType: ExtLotteryType;
  issue: string;
  drawDate: string;
  /**
   * kl8: 20 个开奖号 (1..80)
   * qlc: 7 个基本号 (1..30)
   * qxc: 7 位开奖号 (前6位 0..9, 第7位 0..14)
   */
  mainNumbers: number[];
  /** 仅 qlc 使用：特别号 (1..30) */
  specialNumber?: number;
  /** 浮动奖金映射（如 qxc/qlc 的 1/2/3 等奖，kl8 的 x10z10） */
  floatingPrizes: Record<string, number>;
  sales: number;
  poolMoney: number;
  source: string;
  updatedAt: string;
}

export interface Kl8TicketEntry {
  lotteryType: 'kl8';
  pick: number;              // 1..10（选一至选十）
  numbers: number[];         // pick..20 个不重复号码 (1..80)
  multiple: number;
}

export interface QlcTicketEntry {
  lotteryType: 'qlc';
  numbers: number[];         // 7..15 个不重复号码 (1..30)
  multiple: number;
}

export interface QxcTicketEntry {
  lotteryType: 'qxc';
  positions: number[][];     // 7 个位置，前6位 0..9，第7位 0..14
  multiple: number;
}

export type ExtTicketEntry = Kl8TicketEntry | QlcTicketEntry | QxcTicketEntry;

export interface ExtPrizeTierSummary {
  key: string;
  label: string;
  totalCount: number;
  unitPrize: number;
  unitTax: number;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
  isFloating: boolean;
}

export interface ExtEntryCheckResult {
  entry: ExtTicketEntry;
  bets: number;
  cost: number;
  tiers: ExtPrizeTierSummary[];
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
}

export interface ExtCheckSummary {
  draw: ExtDrawRecord;
  entries: ExtEntryCheckResult[];
  aggregatedTiers: ExtPrizeTierSummary[];
  totalBets: number;
  totalCost: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
  floatingPrizeMissing: boolean;
}

export interface ExtOcrResult {
  issue: string | null;
  entries: ExtTicketEntry[];
  notes: string;
  warnings: string[];
  engineUsed: 'workers_ai' | 'external';
  fallbackUsed: boolean;
}

export interface MultiIssueItemSummary {
  issue: string;
  drawDate: string;
  cost: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  isWinner: boolean;
}

export interface MultiIssueCheckSummary {
  lotteryType: LotteryType;
  checkedCount: number;
  winningIssuesCount: number;
  totalCost: number;
  totalGross: number;
  totalTax: number;
  totalNet: number;
  items: MultiIssueItemSummary[];
}
