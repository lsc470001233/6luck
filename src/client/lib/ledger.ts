import type { LotteryType } from '../../shared/types';

export interface LedgerEntry {
  id: string;
  lotteryType: LotteryType;
  lotteryLabel: string;
  issueLabel: string;
  cost: number;
  netPrize: number;
  createdAt: string;
}

const LEDGER_KEY = '6luck_ledger_v1';

export function loadLedger(): LedgerEntry[] {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LedgerEntry[]) : [];
  } catch {
    return [];
  }
}

export function addLedgerEntry(entry: Omit<LedgerEntry, 'id' | 'createdAt'>): LedgerEntry[] {
  const list = loadLedger();
  const next: LedgerEntry = {
    ...entry,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [next, ...list].slice(0, 300);
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function removeLedgerEntry(id: string): LedgerEntry[] {
  const updated = loadLedger().filter((e) => e.id !== id);
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function clearLedger(): void {
  try {
    localStorage.removeItem(LEDGER_KEY);
  } catch {
    // ignore
  }
}
