import type { RuntimeEnv } from "./env.js";
import { listPaperTrades } from "./paper/ledger.js";
import { recordJournalEntrySafely, listJournal } from "./journal/store.js";

export interface JournalAutoSyncResult {
  syncedCount: number;
  skippedCount: number;
  totalPaperTrades: number;
  journalTotal: number;
}

export async function autoSyncPaperTradesToJournal(env: RuntimeEnv): Promise<JournalAutoSyncResult> {
  const paperView = await listPaperTrades(env, 100);
  const existingJournal = await listJournal(env, 500);
  const existingTradeIds = new Set(existingJournal.map((j) => j.orderId || `${j.ticker}-${j.time}`));

  let syncedCount = 0;
  let skippedCount = 0;

  for (const trade of paperView.trades) {
    const tradeKey = trade.id || `paper-${trade.symbol}-${trade.timestamp}`;
    if (existingTradeIds.has(tradeKey)) {
      skippedCount++;
      continue;
    }

    const recorded = await recordJournalEntrySafely(env, {
      ticker: trade.symbol.toUpperCase(),
      side: trade.side === "buy" ? "buy" : "sell",
      quantity: trade.quantity || 1,
      price: trade.price,
      time: trade.timestamp || new Date().toISOString(),
      mode: "paper",
      status: "filled",
      signalId: null,
      whySummaryKo: `모의매매 자동 기록 (${trade.reason || "전략 신호"})`,
      strategy: trade.strategy || "PAPER_AUTO",
      orderId: tradeKey,
      fillPrice: trade.price,
      fillQuantity: trade.quantity || 1,
      fillTime: trade.timestamp || new Date().toISOString(),
      exitPrice: null,
    });

    if (recorded) {
      syncedCount++;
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
