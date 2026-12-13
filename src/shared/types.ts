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
  updatedAt: string;
}

export interface OcrResult {
  issue: string | null;
  entries: TicketEntry[];
  notes: string;
  warnings: string[];
  engineUsed: 'workers_ai' | 'external';
  fallbackUsed: boolean;
}
