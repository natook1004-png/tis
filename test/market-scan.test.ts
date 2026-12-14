import { describe, expect, it } from "vitest";
import { evaluateMarketScanItem } from "../src/analysis/market-scan.js";
import { marketScanRoute } from "../src/analysis-scan-route.js";
import type { Bar } from "../src/analysis/bars.js";

function makeBars(count: number, trend: (i: number) => { close: number; volume: number }): Bar[] {
  const bars: Bar[] = [];
  const baseDate = new Date("2026-01-01T00:00:00.000Z");
  for (let i = 0; i < count; i++) {
    const d = new Date(baseDate.getTime() + i * 86400000).toISOString().slice(0, 10);
    const { close, volume } = trend(i);
    bars.push({
      date: d,
      open: close,
      high: close * 1.01,
      low: close * 0.99,
      close,
      volume,
    });
  }
  return bars;
}

describe("Market Scan Logic", () => {
  it("detects volume surge when volume is 2x+ compared to previous", () => {
    const bars = makeBars(25, (i) => ({
      close: 100 + i,
      volume: i === 24 ? 400 : 100,
    }));
    const res = evaluateMarketScanItem("SURGE_SYM", bars, "volume_surge");
    expect(res.symbol).toBe("SURGE_SYM");
    expect(res.matched).toBe(true);
    expect(res.indicators.volumeRatio).toBeGreaterThanOrEqual(2.0);
    expect(res.reason).toContain("거래량 급증");
  });

  it("detects oversold RSI", () => {
    const bars = makeBars(30, (i) => ({
      close: 150 - i * 3,
      volume: 100,
    }));
    const res = evaluateMarketScanItem("DOWN_SYM", bars, "oversold_rsi");
    expect(res.matched).toBe(true);
    expect(res.indicators.rsi14).not.toBeNull();
    expect(res.indicators.rsi14!).toBeLessThanOrEqual(35);
    expect(res.reason).toContain("과매도 구간");
  });

  it("returns safe defaults on insufficient bars", () => {
    const res = evaluateMarketScanItem("EMPTY", [], "volume_surge");
    expect(res.matched).toBe(false);
    expect(res.score).toBe(0);
    expect(res.reason).toContain("데이터 부족");
  });

  it("routes market scan request via mock body bars", async () => {
    const bars = makeBars(25, (i) => ({
      close: 100 + i,
      volume: i === 24 ? 300 : 100,
    }));
    const env = { TIS_CACHE: { get: async () => null, put: async () => {} } } as any;
    const url = new URL("https://example.com/api/scan/market?preset=volume_surge");
    const body = {
      preset: "volume_surge",
      symbols: ["SURGE_SYM"],
      barsBySymbol: { SURGE_SYM: bars },
    };
    const res = await marketScanRoute(env, url, body);
    expect(res.preset).toBe("volume_surge");
    expect(res.total).toBe(1);
    expect(res.count).toBe(1);
    expect(res.matches[0].symbol).toBe("SURGE_SYM");
    expect(res.orderPlaced).toBe(false);
  });
});
