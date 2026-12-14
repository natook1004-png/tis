import { describe, expect, it } from "vitest";
import { predictMarketTrend } from "../src/analysis/ai-market-forecast.js";
import { marketForecastRoute } from "../src/analysis-forecast-route.js";
import type { Bar } from "../src/analysis/bars.js";

function mockBars(count: number, trend: "up" | "down" | "flat" = "flat"): Bar[] {
  const bars: Bar[] = [];
  let price = 100;
  const startDate = new Date("2026-01-01");
  for (let i = 0; i < count; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    const step = trend === "up" ? 1.5 : trend === "down" ? -1.5 : (i % 2 === 0 ? 0.5 : -0.5);
    price += step;
    bars.push({
      date: dateStr,
      open: price - 0.2,
      high: price + 1,
      low: price - 1,
      close: price,
      volume: 100000,
    });
  }
  return bars;
}

describe("predictMarketTrend", () => {
  it("handles empty bars gracefully", () => {
    const res = predictMarketTrend("AAPL", []);
    expect(res.quality).toBe("UNMEASURED");
    expect(res.confidence).toBe(0);
  });

  it("calculates bullish forecast for upward trending bars", () => {
    const bars = mockBars(30, "up");
    const res = predictMarketTrend("NVDA", bars, 5);
    expect(res.quality).toBe("MEASURED");
    expect(res.symbol).toBe("NVDA");
    expect(res.trend).toBe("BULLISH");
    expect(res.predictedReturnPct).toBeGreaterThan(0);
  });

  it("triggers crash warning alert on sharp downward bars", () => {
    const bars = mockBars(30, "down");
    const res = predictMarketTrend("TSLA", bars, 5);
    expect(res.quality).toBe("MEASURED");
    expect(res.trend).toBe("BEARISH");
    expect(res.alerts.some((a) => a.type === "CRASH_WARNING")).toBe(true);
  });
});

describe("marketForecastRoute", () => {
  it("returns forecast structure for valid URL", async () => {
    const mockEnv = {
      TIS_CACHE: {
        get: async () => null,
        put: async () => {},
      },
    } as any;
    const url = new URL("https://tis.internal/api/market-forecast?symbol=AAPL&horizon=5");
    const res = await marketForecastRoute(mockEnv, url);
    expect(res.symbol).toBe("AAPL");
    expect(res.orderPlaced).toBe(false);
    expect(res.forecast).toBeDefined();
  });
});
