import { describe, expect, test } from "vitest";
import { runBacktest } from "../src/analysis/backtest.js";

describe("runBacktest", () => {
  test("returns measured result for simple bar data", async () => {
    const bars = [
      { date: "2023-01-01", open: 100, high: 110, low: 90, close: 105, volume: 1000 },
      { date: "2023-01-02", open: 105, high: 115, low: 95, close: 110, volume: 1200 },
      { date: "2023-01-03", open: 110, high: 120, low: 100, close: 115, volume: 1300 },
    ];
    const result = await runBacktest({ bars, splitAdjusted: false, recordJournal: false });
    expect(result.backtest).toHaveProperty("hits");
    expect(Array.isArray(result.backtest.hits)).toBe(true);
    expect(result.journalRecorded).toBe(0);
  });
});
