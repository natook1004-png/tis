import { describe, expect, it } from "vitest";
import type { Bar } from "../src/analysis/bars.js";
import { analyzeLeveragedDivergence } from "../src/analysis/divergence.js";
import { divergenceAutoTradeEnabled } from "../src/trading/mode.js";
import { runAutoTrade } from "../src/trading/strategy.js";
import { asWorkerEnv, countingBroker, testEnv } from "./helpers.js";
import { handleRequest } from "../src/server.js";

describe("leveraged divergence", () => {
  it("flags an abnormal gap during a sharp underlying drop", () => {
    const underlyingReturns: number[] = Array.from({ length: 28 }, (_, index) => (index % 2 === 0 ? 0.05 : -0.05));
    underlyingReturns.push(-4);
    const etfReturns = underlyingReturns.map((value, index) => (index === underlyingReturns.length - 1 ? -15 : value * 2 + (index % 2 === 0 ? 0.1 : -0.1)));
    const result = analyzeLeveragedDivergence({
      symbol: "NVDL",
      etfBars: barsFromReturns(100, etfReturns),
      underlyingBars: barsFromReturns(100, underlyingReturns),
    });
    expect(result.leverageFactor).toBe(2);
    expect(result.leverageQuality).toBe("PARTIAL");
    expect(result.feedsAutoTrading).toBe(false);
    expect(result.latest?.gapPct).toBeCloseTo(-7, 1);
    expect(result.latest?.flag).toBe("ABNORMAL_GAP_DURING_DROP");
    expect(result.latest?.zScore).not.toBe(0);
    expect(result.dropFlagCount).toBeGreaterThan(0);
  });

  it("does not invent a z-score when the gap never varies", () => {
    const returns = Array.from({ length: 30 }, () => 0.2);
    const result = analyzeLeveragedDivergence({
      symbol: "NVDL",
      leverageFactor: 2,
      etfBars: barsFromReturns(50, returns.map((value) => value * 2)),
      underlyingBars: barsFromReturns(50, returns),
    });
    expect(result.leverageQuality).toBe("MEASURED");
    expect(result.latest?.gapPct).toBeCloseTo(0, 4);
    expect(result.latest?.zScore).toBeNull();
    expect(result.latest?.abnormal).toBeNull();
    expect(result.latest?.flag).toBe("UNMEASURED");
  });

  it("marks a missing underlying session and an unknown leverage as unmeasured", () => {
    const returns = Array.from({ length: 25 }, () => 0.1);
    const etf = barsFromReturns(40, returns);
    const underlying = barsFromReturns(40, returns);
    underlying.pop();
    const missingBar = analyzeLeveragedDivergence({ symbol: "NVDL", leverageFactor: 2, etfBars: etf, underlyingBars: underlying });
    expect(missingBar.latest?.gapPct).toBeNull();
    expect(missingBar.latest?.flag).toBe("UNMEASURED");
    expect(missingBar.latest?.missing).toContain("UNDERLYING_BAR");
    const unknown = analyzeLeveragedDivergence({ symbol: "SNXX", etfBars: etf, underlyingBars: barsFromReturns(40, returns) });
    expect(unknown.leverageFactor).toBeNull();
    expect(unknown.quality).toBe("UNMEASURED");
    expect(unknown.abnormalCount).toBeNull();
    expect(unknown.days.every((day) => day.gapPct === null)).toBe(true);
    expect(analyzeLeveragedDivergence({ symbol: "NVDL", leverageFactor: 0, etfBars: etf, underlyingBars: barsFromReturns(40, returns) }).missing).toContain("INVALID_LEVERAGE");
  });

  it("stays out of auto-trading unless the strategy config explicitly opts in", async () => {
    const underlyingReturns: number[] = Array.from({ length: 28 }, (_, index) => (index % 2 === 0 ? 0.05 : -0.05));
    underlyingReturns.push(-4);
    const etfReturns = underlyingReturns.map((value, index) =>
      index === underlyingReturns.length - 1 ? -15 : value * 2 + (index % 2 === 0 ? 0.1 : -0.1),
    );
    const etfBars = barsFromReturns(80, etfReturns);
    const underlyingBars = barsFromReturns(80, underlyingReturns);
    const now = new Date("2026-11-12T15:00:00Z");
    const off = countingBroker();
    await runAutoTrade(testEnv({ STRATEGY_SYMBOLS: "NVDL", STRATEGY_ENABLED: "true", TICKER_ALLOWLIST: "NVDL", TRADING_MODE: "paper" }), {
      now,
      barsBySymbol: { NVDL: etfBars },
      underlyingBarsBySymbol: { NVDL: underlyingBars },
      broker: off,
    });
    expect(divergenceAutoTradeEnabled(testEnv())).toBe(false);
    expect(off.orders).toHaveLength(0);

    const on = countingBroker();
    const traded = await runAutoTrade(
      testEnv({
        STRATEGY_SYMBOLS: "NVDL",
        STRATEGY_ENABLED: "true",
        STRATEGY_DIVERGENCE: "true",
        STRATEGY_DIVERGENCE_SIDE: "sell",
        TICKER_ALLOWLIST: "NVDL",
        TRADING_MODE: "paper",
      }),
      { now, barsBySymbol: { NVDL: etfBars }, underlyingBarsBySymbol: { NVDL: underlyingBars }, broker: on },
    );
    expect(traded.divergenceConfigured).toBe(true);
    expect(on.orders).toHaveLength(1);
    expect(on.orders[0]?.side).toBe("sell");

    const disabledMaster = countingBroker();
    await runAutoTrade(
      testEnv({
        STRATEGY_SYMBOLS: "NVDL",
        STRATEGY_ENABLED: "false",
        STRATEGY_DIVERGENCE: "true",
        STRATEGY_DIVERGENCE_SIDE: "sell",
        TICKER_ALLOWLIST: "NVDL",
        TRADING_MODE: "paper",
      }),
      { now, barsBySymbol: { NVDL: etfBars }, underlyingBarsBySymbol: { NVDL: underlyingBars }, broker: disabledMaster },
    );
    expect(disabledMaster.orders).toHaveLength(0);
  });

  it("is included in the read-only summary and does not place an order", async () => {
    const env = testEnv();
    const returns = Array.from({ length: 24 }, () => 0.2);
    const response = await handleRequest(
      new Request("https://tis.example/api/analysis/leveraged-divergence", {
        method: "POST",
        headers: { authorization: "Bearer read-key-test" },
        body: JSON.stringify({
          symbol: "NVDL",
          leverageFactor: 2,
          etfBars: barsFromReturns(10, returns.map((value) => value * 2)),
          underlyingBars: barsFromReturns(10, returns),
        }),
      }),
      asWorkerEnv(env),
    );
    const payload = (await response.json()) as { feedsAutoTrading: boolean; orderPlaced: boolean; strategyDivergenceEnabled: boolean };
    expect(response.status).toBe(200);
    expect(payload.feedsAutoTrading).toBe(false);
    expect(payload.orderPlaced).toBe(false);
    expect(payload.strategyDivergenceEnabled).toBe(false);
    const summary = await handleRequest(new Request("https://tis.example/api/summary?symbol=NVDL", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env));
    const summaryBody = (await summary.json()) as { summaries: { leveragedDivergence: { feedsAutoTrading: boolean } }[] };
    expect(summaryBody.summaries[0]?.leveragedDivergence.feedsAutoTrading).toBe(false);
  });
});

function barsFromReturns(start: number, returnsPct: number[]): Bar[] {
  const closes = [start];
  for (const value of returnsPct) closes.push((closes.at(-1) ?? start) * (1 + value / 100));
  return closes.map((close, index) => ({
    date: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
    open: close,
    high: close * 1.001,
    low: close * 0.999,
    close,
    volume: 1_000,
  }));
}
