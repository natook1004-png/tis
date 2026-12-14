import type { RuntimeEnv } from "./env.js";
import { listJournal, journalView, parseMarks } from "./journal/store.js";

export interface TradeRecord {
  ticker?: string;
  side?: string;
  quantity?: number;
  price?: number;
  fillPrice?: number | null;
  exitPrice?: number | null;
  pnl?: number | null;
  strategy?: string | null;
  mode?: string;
  time?: string;
  [key: string]: unknown;
}

export interface StrategyPerformance {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number | null;
  totalPnl: number;
}

export interface PerformanceAnalytics {
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakEvenTrades: number;
  winRatePct: number | null;
  totalPnl: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  avgTradePnl: number | null;
  maxWin: number | null;
  maxLoss: number | null;
  maxDrawdown: number;
  byStrategy: Record<string, StrategyPerformance>;
  byTicker: Record<string, { totalTrades: number; winRatePct: number | null; totalPnl: number }>;
}

export function computeTradePnl(trade: TradeRecord): number | null {
  if (typeof trade.pnl === "number" && Number.isFinite(trade.pnl)) {
    return Math.round(trade.pnl * 100) / 100;
  }
  const entry = trade.fillPrice ?? trade.price;
  const exit = trade.exitPrice;
  if (typeof exit !== "number" || !Number.isFinite(exit) || typeof entry !== "number" || !Number.isFinite(entry) || entry <= 0) {
    return null;
  }
  const qty = typeof trade.quantity === "number" && trade.quantity > 0 ? trade.quantity : 1;
  const side = String(trade.side ?? "buy").toLowerCase();
  const diff = side === "sell" ? entry - exit : exit - entry;
  return Math.round(diff * qty * 100) / 100;
}

export function calculateJournalPerformance(trades: TradeRecord[]): PerformanceAnalytics {
  let closedTrades = 0;
  let openTrades = 0;
  let winningTrades = 0;
  let losingTrades = 0;
  let breakEvenTrades = 0;
  let totalPnl = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let maxWin: number | null = null;
  let maxLoss: number | null = null;

  const byStrategy: Record<string, StrategyPerformance> = {};
  const byTicker: Record<string, { totalTrades: number; winningTrades: number; losingTrades: number; totalPnl: number }> = {};

  let cumulativePnl = 0;
  let peakPnl = 0;
  let maxDrawdown = 0;

  for (const trade of trades) {
    const ticker = String(trade.ticker ?? "UNKNOWN").toUpperCase();
    const strategy = String(trade.strategy ?? "default");
    const pnl = computeTradePnl(trade);

    if (!byStrategy[strategy]) {
      byStrategy[strategy] = { totalTrades: 0, winningTrades: 0, losingTrades: 0, winRatePct: null, totalPnl: 0 };
    }
    byStrategy[strategy].totalTrades += 1;

    if (!byTicker[ticker]) {
      byTicker[ticker] = { totalTrades: 0, winningTrades: 0, losingTrades: 0, totalPnl: 0 };
    }
    byTicker[ticker].totalTrades += 1;

    if (pnl === null) {
      openTrades += 1;
      continue;
    }

    closedTrades += 1;
    totalPnl = Math.round((totalPnl + pnl) * 100) / 100;
    byStrategy[strategy].totalPnl = Math.round((byStrategy[strategy].totalPnl + pnl) * 100) / 100;
    byTicker[ticker].totalPnl = Math.round((byTicker[ticker].totalPnl + pnl) * 100) / 100;

    if (pnl > 0) {
      winningTrades += 1;
      grossProfit = Math.round((grossProfit + pnl) * 100) / 100;
      byStrategy[strategy].winningTrades += 1;
      byTicker[ticker].winningTrades += 1;
      if (maxWin === null || pnl > maxWin) maxWin = pnl;
    } else if (pnl < 0) {
      losingTrades += 1;
      grossLoss = Math.round((grossLoss + Math.abs(pnl)) * 100) / 100;
      byStrategy[strategy].losingTrades += 1;
      byTicker[ticker].losingTrades += 1;
      if (maxLoss === null || pnl < maxLoss) maxLoss = pnl;
    } else {
      breakEvenTrades += 1;
    }

    cumulativePnl += pnl;
    if (cumulativePnl > peakPnl) peakPnl = cumulativePnl;
    const dd = peakPnl - cumulativePnl;
    if (dd > maxDrawdown) maxDrawdown = Math.round(dd * 100) / 100;
  }

  for (const key of Object.keys(byStrategy)) {
    const s = byStrategy[key];
    const closed = s.winningTrades + s.losingTrades;
    s.winRatePct = closed > 0 ? Math.round((s.winningTrades / closed) * 1000) / 10 : null;
  }

  const tickerSummary: Record<string, { totalTrades: number; winRatePct: number | null; totalPnl: number }> = {};
  for (const [t, data] of Object.entries(byTicker)) {
    const closed = data.winningTrades + data.losingTrades;
    tickerSummary[t] = {
      totalTrades: data.totalTrades,
      winRatePct: closed > 0 ? Math.round((data.winningTrades / closed) * 1000) / 10 : null,
      totalPnl: data.totalPnl,
    };
  }

  const winRatePct = closedTrades > 0 ? Math.round((winningTrades / closedTrades) * 1000) / 10 : null;
  const profitFactor = grossLoss > 0 ? Math.round((grossProfit / grossLoss) * 100) / 100 : grossProfit > 0 ? null : 0;
  const avgTradePnl = closedTrades > 0 ? Math.round((totalPnl / closedTrades) * 100) / 100 : null;

  return {
    totalTrades: trades.length,
    closedTrades,
    openTrades,
    winningTrades,
    losingTrades,
    breakEvenTrades,
    winRatePct,
    totalPnl,
    grossProfit,
    grossLoss,
    profitFactor,
    avgTradePnl,
    maxWin,
    maxLoss,
    maxDrawdown,
    byStrategy,
    byTicker: tickerSummary,
  };
}

export async function journalPerformanceRoute(env: RuntimeEnv, url: URL, publicView = false) {
  const rawTrades = await listJournal(env, 500);
  const rows = journalView(rawTrades, parseMarks(url.searchParams.get("marks")));
  const trades = publicView ? rows.filter((r) => r.mode !== "live") : rows;
  const performance = calculateJournalPerformance(trades);
  return {
    ok: true,
    performance,
    count: trades.length,
    orderPlaced: false as const,
  };
}
