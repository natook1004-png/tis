import { describe, expect, it } from "vitest";
import { calculateJournalPerformance, computeTradePnl } from "../src/analysis-journal-performance.js";

describe("computeTradePnl", () => {
  it("computes buy side trade PnL correctly", () => {
    const pnl = computeTradePnl({
      side: "buy",
      price: 100,
      exitPrice: 115,
      quantity: 2,
    });
    expect(pnl).toBe(30);
  });

  it("computes sell side trade PnL correctly", () => {
    const pnl = computeTradePnl({
      side: "sell",
      price: 100,
      exitPrice: 90,
      quantity: 3,
    });
    expect(pnl).toBe(30);
  });

  it("returns null if position is not closed", () => {
    const pnl = computeTradePnl({
      side: "buy",
      price: 100,
      exitPrice: null,
      quantity: 1,
    });
    expect(pnl).toBeNull();
  });

  it("prioritizes precomputed pnl field if present", () => {
    const pnl = computeTradePnl({
      side: "buy",
      price: 100,
      exitPrice: 120,
      pnl: 55.45,
    });
    expect(pnl).toBe(55.45);
  });
});

describe("calculateJournalPerformance", () => {
  it("handles empty journal trades safely", () => {
    const perf = calculateJournalPerformance([]);
    expect(perf.totalTrades).toBe(0);
    expect(perf.closedTrades).toBe(0);
    expect(perf.openTrades).toBe(0);
    expect(perf.winRatePct).toBeNull();
    expect(perf.profitFactor).toBeNull();
    expect(perf.totalPnl).toBe(0);
    expect(perf.maxDrawdown).toBe(0);
  });

  it("calculates performance metrics, win rate, and profit factor correctly", () => {
    const sampleTrades = [
      { ticker: "SOXL", side: "buy", quantity: 10, price: 20, exitPrice: 25, strategy: "256Reversal" }, // +50 win
      { ticker: "SOXL", side: "buy", quantity: 10, price: 25, exitPrice: 22, strategy: "256Reversal" }, // -30 loss
      { ticker: "NVDA", side: "buy", quantity: 5, price: 100, exitPrice: 120, strategy: "Alpha" },      // +100 win
      { ticker: "TSLA", side: "buy", quantity: 2, price: 200, exitPrice: null, strategy: "Elliott" },   // open
    ];

    const perf = calculateJournalPerformance(sampleTrades);
    expect(perf.totalTrades).toBe(4);
    expect(perf.closedTrades).toBe(3);
    expect(perf.openTrades).toBe(1);
    expect(perf.winningTrades).toBe(2);
    expect(perf.losingTrades).toBe(1);
    expect(perf.winRatePct).toBeCloseTo(66.7, 1);
    expect(perf.grossProfit).toBe(150);
    expect(perf.grossLoss).toBe(30);
    expect(perf.totalPnl).toBe(120);
    expect(perf.profitFactor).toBe(5);
    expect(perf.maxWin).toBe(100);
    expect(perf.maxLoss).toBe(-30);

    // Breakdown checks
    expect(perf.byStrategy["256Reversal"].totalTrades).toBe(2);
    expect(perf.byStrategy["256Reversal"].totalPnl).toBe(20);
    expect(perf.byTicker["SOXL"].totalPnl).toBe(20);
    expect(perf.byTicker["NVDA"].totalPnl).toBe(100);
    expect(perf.byTicker["TSLA"].totalPnl).toBe(0);
  });
});
