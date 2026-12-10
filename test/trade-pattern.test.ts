import { describe, expect, it } from "vitest";
import { analyzeTradePatterns } from "../src/analysis/trade-pattern.js";

describe("analyzeTradePatterns", () => {
  it("handles empty trade list", () => {
    const result = analyzeTradePatterns([]);
    expect(result.totalTrades).toBe(0);
    expect(result.winRate).toBe(0);
    expect(result.recommendations.length).toBeGreaterThan(0);
  });

  it("calculates win rate and profit factor correctly", () => {
    const trades = [
      { pnl: 100, pnlPercent: 5, entryTime: "2026-12-08T10:00:00Z" },
      { pnl: -50, pnlPercent: -2.5, entryTime: "2026-12-08T11:00:00Z" },
      { pnl: 200, pnlPercent: 10, entryTime: "2026-12-08T12:00:00Z" },
    ];
    const result = analyzeTradePatterns(trades);
    expect(result.totalTrades).toBe(3);
    expect(result.winCount).toBe(2);
    expect(result.lossCount).toBe(1);
    expect(result.winRate).toBe(66.7);
    expect(result.profitFactor).toBe(6);
    expect(result.maxConsecutiveWins).toBe(1);
  });

  it("detects overtrading and revenge trading risks", () => {
    const trades = [
      { pnl: -10, pnlPercent: -1, exitTime: "2026-12-08T10:00:00Z" },
      { pnl: -20, pnlPercent: -2, entryTime: "2026-12-08T10:05:00Z", exitTime: "2026-12-08T10:10:00Z" },
      { pnl: 10, pnlPercent: 1, entryTime: "2026-12-08T11:00:00Z" },
      { pnl: 10, pnlPercent: 1, entryTime: "2026-12-08T12:00:00Z" },
      { pnl: 10, pnlPercent: 1, entryTime: "2026-12-08T13:00:00Z" },
    ];
    const result = analyzeTradePatterns(trades);
    expect(result.behaviorFlags.overtradingDetected).toBe(true);
    expect(result.behaviorFlags.revengeTradingRisk).toBe(true);
  });
});
