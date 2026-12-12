import type { RuntimeEnv } from "./env.js";
import { listJournal, recordJournalEntrySafely } from "./journal/store.js";
import { listPaperTrades } from "./paper/ledger.js";

export interface RawTradeInput {
  id?: string;
  ticker?: string;
  symbol?: string;
  side?: "buy" | "sell";
  quantity?: number;
  qty?: number;
  price?: number;
  time?: string;
  timestamp?: string;
  mode?: "paper" | "backtest" | "live";
  strategy?: string;
  notes?: string;
}

export interface JournalSyncResult {
  ok: boolean;
  syncedCount: number;
  skippedCount: number;
  entries: Array<{
    id?: string;
    ticker: string;
    side: "buy" | "sell";
    price: number;
    time: string;
    mode: string;
  }>;
  orderPlaced: false;
}

export async function syncJournalFromTrades(
  env: RuntimeEnv,
  rawTrades: RawTradeInput[]
): Promise<{ syncedCount: number; skippedCount: number; items: any[] }> {
  const existing = await listJournal(env, 200);
  const existingKeys = new Set(
    existing.map((e) => `${e.ticker}_${e.side}_${e.price}_${(e.time || "").slice(0, 16)}`)
  );

  let syncedCount = 0;
  let skippedCount = 0;
  const items: any[] = [];

  for (const trade of rawTrades) {
    const ticker = String(trade.ticker || trade.symbol || "").toUpperCase();
    if (!ticker) {
      skippedCount++;
      continue;
    }
    const side = trade.side === "sell" ? "sell" : "buy";
    const quantity = Number(trade.quantity ?? trade.qty ?? 1);
    const price = Number(trade.price ?? 0);
    const time = trade.time || trade.timestamp || new Date().toISOString();
    const key = `${ticker}_${side}_${price}_${time.slice(0, 16)}`;

    if (existingKeys.has(key)) {
      skippedCount++;
      continue;
    }

    const entry = await recordJournalEntrySafely(env, {
      ticker,
      side,
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      price: Number.isFinite(price) && price > 0 ? price : 0,
      time,
      mode: trade.mode || "paper",
      status: "executed",
      signalId: trade.id || null,
      whySummaryKo: trade.notes || "자동 수집 투자 일지",
      strategy: trade.strategy || "auto-sync",
      orderId: trade.id || null,
      fillPrice: price,
      fillQuantity: quantity,
      fillTime: time,
      exitPrice: null,
    });

    if (entry) {
      existingKeys.add(key);
      syncedCount++;
      items.push(entry);
    } else {
      skippedCount++;
    }
  }

  return { syncedCount, skippedCount, items };
}

export async function autoSyncJournalRoute(
  env: RuntimeEnv,
  body: Record<string, unknown>
): Promise<JournalSyncResult> {
  let trades: RawTradeInput[] = [];

  if (Array.isArray(body.trades)) {
    trades = body.trades as RawTradeInput[];
  } else {
    try {
      const paper = await listPaperTrades(env, 50);
      if (Array.isArray(paper?.trades)) {
        trades = paper.trades.map((pt: any) => ({
          id: pt.id,
          ticker: pt.symbol || pt.ticker,
          side: pt.side,
          quantity: pt.quantity || pt.qty,
          price: pt.price,
          time: pt.timestamp || pt.time,
          mode: "paper",
          strategy: pt.strategy || "paper-trade",
          notes: "모의 거래 자동 수집 일지",
        }));
      }
    } catch {
      trades = [];
    }
  }

  const result = await syncJournalFromTrades(env, trades);
  return {
    ok: true,
    syncedCount: result.syncedCount,
    skippedCount: result.skippedCount,
    entries: result.items.map((item) => ({
      id: item.id,
      ticker: item.ticker,
      side: item.side,
      price: item.price,
      time: item.time,
      mode: item.mode,
    })),
    orderPlaced: false,
  };
}
