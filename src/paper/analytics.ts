import type { RuntimeEnv } from "../env.js";
import { listPaperTrades } from "./ledger.js";

export interface PaperTradeRecord {
  id?: string;
  ticker?: string;
  symbol?: string;
  side?: string;
  price?: number;
  quantity?: number;
  pnl?: number | null;
  realizedPnl?: number | null;
  strategy?: string | null;
  status?: string;
  time?: string;
  timestamp?: string | number;
}

export interface PaperAnalyticsSummary {
  totalTrades: number;
  winCount: number;
  lossCount: number;
  winRate: number;
  totalPnL: number;
  profitFactor: number | null;
  avgProfit: number | null;
  avgLoss: number | null;
  strategyStats: Record<string, { trades: number; pnl: number; winRate: number }>;
}

export function analyzePaperTrades(trades: PaperTradeRecord[]): PaperAnalyticsSummary {
  let winCount = 0;
  let lossCount = 0;
  let totalPnL = 0;
  let totalWinPnL = 0;
  let totalLossPnL = 0;
  const strategyMap: Record<string, { trades: number; pnl: number; wins: number }> = {};

  for (const t of trades) {
    const pnl = typeof t.pnl === "number" ? t.pnl : (typeof t.realizedPnl === "number" ? t.realizedPnl : 0);
    totalPnL += pnl;

    if (pnl > 0) {
      winCount++;
      totalWinPnL += pnl;
    } else if (pnl < 0) {
      lossCount++;
      totalLossPnL += Math.abs(pnl);
    }

    const strat = t.strategy || "UNKNOWN";
    if (!strategyMap[strat]) {
      strategyMap[strat] = { trades: 0, pnl: 0, wins: 0 };
    }
    strategyMap[strat].trades++;
    strategyMap[strat].pnl += pnl;
    if (pnl > 0) strategyMap[strat].wins++;
  }

  const totalTrades = trades.length;
  const winRate = totalTrades > 0 ? Number(((winCount / totalTrades) * 100).toFixed(2)) : 0;
  const profitFactor = totalLossPnL > 0 ? Number((totalWinPnL / totalLossPnL).toFixed(2)) : (totalWinPnL > 0 ? 999 : null);
  const avgProfit = winCount > 0 ? Number((totalWinPnL / winCount).toFixed(2)) : null;
  const avgLoss = lossCount > 0 ? Number((totalLossPnL / lossCount).toFixed(2)) : null;

  const strategyStats: Record<string, { trades: number; pnl: number; winRate: number }> = {};
  for (const [key, val] of Object.entries(strategyMap)) {
    strategyStats[key] = {
      trades: val.trades,
      pnl: Number(val.pnl.toFixed(2)),
      winRate: val.trades > 0 ? Number(((val.wins / val.trades) * 100).toFixed(2)) : 0,
    };
  }

  return {
    totalTrades,
    winCount,
    lossCount,
    winRate,
    totalPnL: Number(totalPnL.toFixed(2)),
    profitFactor,
    avgProfit,
    avgLoss,
    strategyStats,
  };
}

export async function paperAnalytics(env: RuntimeEnv): Promise<PaperAnalyticsSummary> {
  const view = await listPaperTrades(env, 500);
  const trades = (view.trades ?? []) as PaperTradeRecord[];
  return analyzePaperTrades(trades);
}
