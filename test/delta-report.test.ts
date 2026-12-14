import { describe, expect, it } from "vitest";
import { computeDeltaReport } from "../src/analysis/delta-report.js";
import { portfolioDeltaRoute } from "../src/analysis-delta-report.js";

describe("Portfolio Delta Report", () => {
  it("비교 스냅샷의 가격, 점수, 지표 변동을 계산하고 하이라이트를 산출한다", () => {
    const previous = [
      {
        symbol: "AAPL",
        price: 150,
        score: 60,
        signal: "HOLD",
        indicators: { rsi14: 45, ma20GapPct: 1.2 },
      },
      {
        symbol: "TSLA",
        price: 200,
        score: 75,
        signal: "BUY",
        indicators: { rsi14: 55 },
      },
    ];

    const current = [
      {
        symbol: "AAPL",
        price: 156,
        score: 72,
        signal: "BUY",
        indicators: { rsi14: 58, ma20GapPct: 3.5 },
      },
      {
        symbol: "TSLA",
        price: 198,
        score: 74,
        signal: "BUY",
        indicators: { rsi14: 54 },
      },
    ];

    const report = computeDeltaReport(current, previous);
    expect(report.itemCount).toBe(2);
    expect(report.changedCount).toBeGreaterThanOrEqual(1);
    expect(report.orderPlaced).toBe(false);

    const aapl = report.items.find((i) => i.symbol === "AAPL");
    expect(aapl).toBeDefined();
    expect(aapl?.priceChange.change).toBe(6);
    expect(aapl?.priceChange.changePct).toBe(4);
    expect(aapl?.scoreChange.diff).toBe(12);
    expect(aapl?.signalChange.changed).toBe(true);
    expect(aapl?.signalChange.previous).toBe("HOLD");
    expect(aapl?.signalChange.current).toBe("BUY");
    expect(aapl?.highlights.length).toBeGreaterThan(0);
    expect(aapl?.highlights.some((h) => h.includes("신호 전환"))).toBe(true);
  });

  it("이전 데이터가 없거나 변동이 없을 때 안전하게 처리한다", () => {
    const current = [
      {
        symbol: "NVDA",
        price: 100,
        score: 80,
        signal: null,
      },
    ];
    const report = computeDeltaReport(current, []);
    expect(report.itemCount).toBe(1);
    expect(report.items[0].priceChange.previous).toBeNull();
    expect(report.items[0].scoreChange.previous).toBeNull();
    expect(report.items[0].signalChange.changed).toBe(false);
    expect(report.orderPlaced).toBe(false);
  });

  it("portfolioDeltaRoute 핸들러가 객체 입력을 올바르게 처리한다", async () => {
    const body = {
      current: [{ symbol: "SPY", price: 500, score: 70 }],
      previous: [{ symbol: "SPY", price: 490, score: 68 }],
    };
    const result = await portfolioDeltaRoute(body);
    expect(result.itemCount).toBe(1);
    expect(result.items[0].symbol).toBe("SPY");
    expect(result.items[0].priceChange.change).toBe(10);
    expect(result.orderPlaced).toBe(false);
  });
});
