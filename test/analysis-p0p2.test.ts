import { describe, expect, it } from "vitest";
import { rankScreenerCandidates } from "../src/analysis/screener.js";
import { summarizePaperPerformance } from "../src/analysis/paper-performance.js";
import { calculatePositionRisk } from "../src/analysis/position-risk.js";
import { buildDailySummaryReport, evaluateEventRisk, inspectMarketHealth } from "../src/analysis/market-health.js";

describe("P0-1 screener", () => {
  it("keeps measured F-Score >= 7 with RSI 35~70 and never imputes a missing score", () => {
    const res = rankScreenerCandidates([
      { symbol: "005930", quality: "MEASURED", fScore: 8, rsi: 50, aboveSma20: true },
      { symbol: "000660", quality: "PARTIAL", fScore: null, rsi: 48, aboveSma20: true },
      { symbol: "035420", quality: "MEASURED", fScore: 6, rsi: 55, aboveSma20: true },
      { symbol: "051910", quality: "MEASURED", fScore: 7, rsi: 78, aboveSma20: true },
      { symbol: "005380", quality: "MEASURED", fScore: 7, rsi: 48, aboveSma20: false },
    ]);
    expect(res.orderPlaced).toBe(false);
    expect(res.qualified.map((q) => q.symbol)).toEqual(["005930", "005380"]);
    expect(res.qualified[0]?.compositeScore).toBe(80 + 15 + 18);
    expect(res.excluded.map((e) => e.reason)).toEqual(["FSCORE_NOT_MEASURED", "FSCORE_BELOW_THRESHOLD", "RSI_OUT_OF_RANGE"]);
  });
  it("rejects impossible F-Scores and missing RSI", () => {
    const res = rankScreenerCandidates([
      { symbol: "a", quality: "MEASURED", fScore: 12, rsi: 50 },
      { symbol: "b", quality: "MEASURED", fScore: 7.5, rsi: 50 },
      { symbol: "c", quality: "MEASURED", fScore: 9, rsi: null },
    ]);
    expect(res.qualified).toEqual([]);
    expect(res.excluded.map((e) => e.reason)).toEqual(["FSCORE_OUT_OF_RANGE", "FSCORE_OUT_OF_RANGE", "RSI_MISSING"]);
  });
});

describe("P0-2 paper performance", () => {
  it("returns null ratios for no trades", () => {
    expect(summarizePaperPerformance([])).toMatchObject({ tradeCount: 0, winRatePct: null, profitFactor: null, totalPnl: 0, maxDrawdown: 0 });
  });
  it("computes win rate, profit factor, total and drawdown in order", () => {
    expect(summarizePaperPerformance([{ pnl: 100 }, { pnl: -40 }, { pnl: -20 }, { pnl: 80 }])).toMatchObject({
      orderPlaced: false, tradeCount: 4, winRatePct: 50, profitFactor: 3, totalPnl: 120, maxDrawdown: 60,
    });
  });
  it("skips unmeasured pnl and leaves profit factor null without losses", () => {
    expect(summarizePaperPerformance([{ pnl: 10 }, { pnl: null }, { pnl: Number.NaN }])).toMatchObject({ tradeCount: 1, profitFactor: null, totalPnl: 10 });
  });
});

describe("P0-3 position risk", () => {
  it("sizes a long position and estimates the liquidation buffer", () => {
    const r = calculatePositionRisk({ side: "LONG", entryPrice: 100, stopPrice: 95, equity: 10000, riskPct: 1, leverage: 5, maintenanceMarginRate: 0.005 });
    expect(r).toMatchObject({ ok: true, orderPlaced: false, maxRiskAmount: 100, quantity: 20, notionalValue: 2000, requiredMargin: 400, estimatedLiquidationPrice: 80.5, liquidationBufferPct: 19.5, warnings: [] });
  });
  it("handles shorts and warns when the stop is past liquidation", () => {
    const r = calculatePositionRisk({ side: "short", entryPrice: 100, stopPrice: 130, equity: 10000, leverage: 5 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estimatedLiquidationPrice).toBe(119.5);
      expect(r.warnings).toContain("STOP_BEYOND_LIQUIDATION");
    }
  });
  it("rejects bad inputs", () => {
    expect(calculatePositionRisk({ side: "LONG", entryPrice: 100, stopPrice: 105, equity: 10000 })).toMatchObject({ ok: false, error: "LONG_STOP_MUST_BE_BELOW_ENTRY" });
    expect(calculatePositionRisk({ side: "SIDEWAYS", entryPrice: 100, stopPrice: 95, equity: 10000 })).toMatchObject({ ok: false, error: "SIDE_MUST_BE_LONG_OR_SHORT" });
    expect(calculatePositionRisk({ entryPrice: 100, stopPrice: 95, equity: 10000, riskPct: 150 })).toMatchObject({ ok: false, error: "RISK_PCT_OVER_100" });
    expect(calculatePositionRisk({ entryPrice: Number.NaN, stopPrice: 95, equity: 10000 })).toMatchObject({ ok: false, error: "INVALID_NUMERIC_INPUT" });
  });
});

describe("P1 market health and daily report", () => {
  const bar = (date: string, close = 11) => ({ date, open: 10, high: 12, low: 9, close, volume: 100 });
  it("reports KRX open on a weekday 10:00 KST with clean bars", () => {
    const h = inspectMarketHealth({ nowIso: "2026-11-24T01:00:00Z", bars: [bar("2026-11-20T00:00:00Z"), bar("2026-11-21T00:00:00Z")] });
    expect(h).toMatchObject({ ok: true, orderPlaced: false, kstDate: "2026-11-24", krxMarketStatus: "OPEN", dataHealthy: true, warnings: [] });
  });
  it("flags holidays, NaN bars, out-of-order bars and MEXC maintenance; allows a missing open", () => {
    const h = inspectMarketHealth({
      nowIso: "2026-12-25T01:00:00Z",
      krxHolidays: ["2026-12-25"],
      mexcMaintenance: true,
      bars: [bar("2026-12-02T00:00:00Z"), { ...bar("2026-12-01T00:00:00Z"), high: Number.NaN }, { ...bar("2026-12-03T00:00:00Z"), open: null }],
    });
    expect(h).toMatchObject({ krxMarketStatus: "CLOSED", mexcStatus: "MAINTENANCE", dataHealthy: false, nanCount: 1, invalidOrderCount: 1 });
    if (h.ok) expect(h.warnings).toContain("MEXC_MAINTENANCE_ACTIVE");
  });
  it("treats 15:31 KST and Saturday as closed", () => {
    expect(inspectMarketHealth({ nowIso: "2026-11-24T06:31:00Z" })).toMatchObject({ krxMarketStatus: "CLOSED" });
    expect(inspectMarketHealth({ nowIso: "2026-11-28T01:00:00Z" })).toMatchObject({ krxMarketStatus: "CLOSED" });
    expect(inspectMarketHealth({ nowIso: "not a date" })).toMatchObject({ ok: false, error: "INVALID_TIMESTAMP" });
  });
  it("builds a summary that says no order was placed", () => {
    const r = buildDailySummaryReport({ kstDate: "2026-11-24", krxMarketStatus: "CLOSED", topCandidates: [{ symbol: "005930", fScore: 8, compositeScore: 113 }], paperSummary: { tradeCount: 4, winRatePct: 50, totalPnl: 120, maxDrawdown: 60 } });
    expect(r.orderPlaced).toBe(false);
    expect(r.markdown).toContain("005930(F8/점수113)");
    expect(r.markdown).toContain("승률 50%");
    expect(r.markdown).toContain("실주문 여부: 없음");
  });
});

describe("P2 event risk", () => {
  it("matches only the symbol's events inside the window", () => {
    const r = evaluateEventRisk({
      symbol: "005930",
      nowIso: "2026-11-24T00:00:00Z",
      events: [
        { symbol: "005930", type: "EARNINGS", title: "잠정실적", dateIso: "2026-11-25T06:00:00Z" },
        { symbol: "000660", type: "EARNINGS", title: "타종목", dateIso: "2026-11-25T06:00:00Z" },
        { symbol: "005930", type: "DART", title: "먼 공시", dateIso: "2026-12-10T00:00:00Z" },
        { symbol: "005930", type: "DART", title: "날짜 없음" },
      ],
    });
    expect(r).toMatchObject({ ok: true, orderPlaced: false, cautionLevel: "HIGH", badge: "EVENT_VOLATILITY_WARNING" });
    if (r.ok) expect(r.matchedEvents.map((e) => e.title)).toEqual(["잠정실적"]);
    expect(evaluateEventRisk({ symbol: "X", nowIso: "2026-11-24T00:00:00Z", events: [] })).toMatchObject({ cautionLevel: "NORMAL", badge: "CLEAR" });
  });
});
