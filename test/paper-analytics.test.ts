import { describe, expect, it } from "vitest";
import { analyzePaperTrades, type PaperTradeRecord } from "../src/paper/analytics.js";

describe("analyzePaperTrades", () => {
  it("calculates correct statistics for sample trades", () => {
    const trades: PaperTradeRecord[] = [
      { id: "1", ticker: "BTC", side: "buy", pnl: 100, strategy: "256Reversal" },
      { id: "2", ticker: "ETH", side: "buy", pnl: -50, strategy: "256Reversal" },
      { id: "3", ticker: "SOL", side: "buy", pnl: 200, strategy: "AlphaEntry" },
      { id: "4", ticker: "ADA", side: "buy", pnl: 0, strategy: "AlphaEntry" },
    ];

    const result = analyzePaperTrades(trades);

    expect(result.totalTrades).toBe(4);
    expect(result.winCount).toBe(2);
    expect(result.lossCount).toBe(1);
    expect(result.winRate).toBe(50);
    expect(result.totalPnL).toBe(250);
    expect(result.profitFactor).toBe(6);
    expect(result.avgProfit).toBe(150);
    expect(result.avgLoss).toBe(50);
    expect(result.strategyStats["256Reversal"]).toEqual({
      trades: 2,
      pnl: 50,
      winRate: 50,
    });
    expect(result.strategyStats["AlphaEntry"]).toEqual({
      trades: 2,
      pnl: 200,
      winRate: 50,
    });
  });

  it("handles empty trades array safely", () => {
    const result = analyzePaperTrades([]);
    expect(result.totalTrades).toBe(0);
    expect(result.winCount).toBe(0);
    expect(result.lossCount).toBe(0);
    expect(result.winRate).toBe(0);
    expect(result.totalPnL).toBe(0);
    expect(result.profitFactor).toBeNull();
    expect(result.avgProfit).toBeNull();
    expect(result.avgLoss).toBeNull();
  });
});
