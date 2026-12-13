import type { RuntimeEnv } from "./env.js";
import { logError } from "./log.js";
import { listPaperTrades, type PaperTradeView } from "./paper/ledger.js";
import type { JournalEntry } from "./journal/pnl.js";
import { recordJournalEntry, listJournal } from "./journal/store.js";

export interface JournalAutoSyncResult {
  syncedCount: number;
  skippedCount: number;
  totalPaperTrades: number;
  journalTotal: number;
}

// 모의 원장 상태 → 일지 상태. "duplicate"는 같은 주문의 중복 기록이라 일지에 넣지 않는다.
const STATUS_MAP: Partial<Record<PaperTradeView["status"], JournalEntry["status"]>> = {
  filled: "filled",
  sent: "intent",
  blocked: "blocked",
  rejected: "rejected",
  uncertain: "uncertain",
};

/** 모의 원장 한 줄을 일지 입력으로 바꾼다. 수량이 미측정(null)이거나 넣지 않을 상태면 null. 수량을 지어내지 않는다. */
export function paperTradeToJournalInput(trade: PaperTradeView, tradeKey: string): Omit<JournalEntry, "id" | "notes"> | null {
  const status = STATUS_MAP[trade.status];
  if (!status || trade.qty === null || !Number.isFinite(trade.qty) || trade.qty <= 0) return null;
  const filled = status === "filled";
  return {
    ticker: trade.symbol.toUpperCase(),
    side: trade.side === "buy" ? "buy" : "sell",
    quantity: trade.qty,
    price: trade.price,
    time: trade.timestamp,
    mode: "paper",
    status,
    signalId: null,
    whySummaryKo: `모의매매 자동 기록 (${trade.reason || "전략 신호"})`,
    strategy: trade.signal || "PAPER_AUTO",
    orderId: tradeKey,
    fillPrice: filled ? trade.price : null,
    fillQuantity: filled ? trade.qty : null,
    fillTime: filled ? trade.timestamp : null,
    exitPrice: null,
  };
}

export async function autoSyncPaperTradesToJournal(env: RuntimeEnv): Promise<JournalAutoSyncResult> {
  const paperView = await listPaperTrades(env, 100);
  const existingJournal = await listJournal(env, 500);
  const existingTradeIds = new Set(existingJournal.map((j) => j.orderId || `${j.ticker}-${j.time}`));

  let syncedCount = 0;
  let skippedCount = 0;

  for (const trade of paperView.trades) {
    const tradeKey = trade.id || `paper-${trade.symbol}-${trade.timestamp}`;
    const input = existingTradeIds.has(tradeKey) ? null : paperTradeToJournalInput(trade, tradeKey);
    if (!input) {
      skippedCount++;
      continue;
    }
    try {
      await recordJournalEntry(env, input);
      existingTradeIds.add(tradeKey);
      syncedCount++;
    } catch (error) {
      logError({ message: "journal auto-sync record failed", error: error instanceof Error ? error.message : "error" });
      skippedCount++;
    }
  }

  const updatedJournal = await listJournal(env, 500);
  return {
    syncedCount,
    skippedCount,
    totalPaperTrades: paperView.trades.length,
    journalTotal: updatedJournal.length,
  };
}

export async function journalAutoRoute(env: RuntimeEnv) {
  const syncResult = await autoSyncPaperTradesToJournal(env);
  return {
    ok: true,
    autoJournal: syncResult,
    orderPlaced: false as const,
  };
}
