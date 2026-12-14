import { describe, expect, it } from "vitest";
import { calculateSelectiveIndicators } from "../src/analysis/selective-indicators.js";
import { selectiveIndicatorsRoute } from "../src/analysis-selective-routes.js";

describe("Selective Indicators Calculation", () => {
  const mockBars = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, "0")}`,
    open: 100 + i,
    high: 105 + i,
    low: 95 + i,
    close: 102 + i,
    volume: 1000 + i * 10,
  }));

  it("calculates only requested indicators (rsi, returns)", () => {
    const result = calculateSelectiveIndicators({
      bars: mockBars,
      indicators: ["rsi", "returns"],
    });

    expect(result.calculated).toEqual(["returns", "rsi14"]);
    expect(result.indicators).toHaveProperty("returns");
    expect(result.indicators).toHaveProperty("rsi14");
    expect(result.indicators).not.toHaveProperty("volumeRatio");
    expect(result.indicators).not.toHaveProperty("surge");
  });

  it("calculates all indicators when none specified", () => {
    const result = calculateSelectiveIndicators({
      bars: mockBars,
    });

    expect(result.calculated.length).toBeGreaterThan(2);
    expect(result.indicators).toHaveProperty("returns");
    expect(result.indicators).toHaveProperty("rsi14");
    expect(result.indicators).toHaveProperty("surge");
    expect(result.indicators).toHaveProperty("screen");
  });

  it("handles route request correctly", async () => {
    const res = await selectiveIndicatorsRoute({
      symbol: "AAPL",
      bars: mockBars,
      indicators: ["volumeRatio"],
    });

    expect(res.symbol).toBe("AAPL");
    expect(res.quality).toBe("MEASURED");
    expect(res.calculated).toEqual(["volumeRatio"]);
    expect(res.orderPlaced).toBe(false);
  });
});
