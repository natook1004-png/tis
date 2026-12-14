import { describe, expect, it } from "vitest";
import { analyzeChartPatterns, findExtrema } from "../src/analysis/chart-patterns.js";
import { chartPatternRoute } from "../src/analysis-chart-patterns.js";
import type { Bar } from "../src/analysis/bars.js";
import type { RuntimeEnv } from "../src/env.js";

function makeBar(date: string, open: number, high: number, low: number, close: number, volume: number = 1000): Bar {
  return { date, open, high, low, close, volume };
}

describe("analyzeChartPatterns Engine", () => {
  it("입력 데이터가 없으면 UNMEASURED를 반환한다", () => {
    const res = analyzeChartPatterns([]);
    expect(res.quality).toBe("UNMEASURED");
    expect(res.missing).toContain("BARS_REQUIRED");
    expect(res.patterns).toEqual([]);
  });

  it("봉 개수가 부족(20개 미만)하면 PARTIAL 및 missing을 반환한다", () => {
    const shortBars: Bar[] = Array.from({ length: 10 }, (_, i) =>
      makeBar(`2026-01-${String(i + 1).padStart(2, "0")}`, 100, 105, 95, 100)
    );
    const res = analyzeChartPatterns(shortBars);
    expect(res.quality).toBe("PARTIAL");
    expect(res.missing).toContain("INSUFFICIENT_BARS_FOR_PATTERNS");
  });

  it("Double Bottom(이중 바닥) 구조를 정확히 감지한다", () => {
    // 하락 -> 저점 1(100) -> 반등(120) -> 저점 2(101) -> 반등(125) 시나리오
    const bars: Bar[] = [];
    let day = 1;
    const addBar = (h: number, l: number, c: number) => {
      const date = `2026-01-${String(day++).padStart(2, "0")}`;
      bars.push(makeBar(date, c, h, l, c));
    };

    // 1단계: 하강 구간
    for (let i = 0; i < 5; i++) addBar(130 - i * 4, 126 - i * 4, 128 - i * 4);
    // 2단계: 저점 1 형성 (약 100)
    addBar(105, 99.5, 100);
    addBar(103, 99.8, 101);
    addBar(106, 101, 105);
    // 3단계: 중간 반등 피크 (약 120)
    addBar(112, 106, 110);
    addBar(121, 115, 120);
    addBar(115, 110, 112);
    // 4단계: 저점 2 형성 (약 101)
    addBar(107, 102, 104);
    addBar(103, 100.5, 101);
    addBar(106, 101, 105);
    // 5단계: 우상향 탈출
    addBar(115, 108, 114);
    addBar(122, 116, 121);
    addBar(128, 122, 126);

    const extrema = findExtrema(bars, 2);
    expect(extrema.length).toBeGreaterThan(0);

    const analysis = analyzeChartPatterns(bars);
    expect(analysis.quality).toBe("MEASURED");
    const doubleBottom = analysis.patterns.find((p) => p.name === "Double Bottom");
    expect(doubleBottom).toBeDefined();
    expect(doubleBottom?.direction).toBe("bullish");
    expect(doubleBottom?.keyLevels.targetPrice).toBeGreaterThan(120);
  });

  it("Double Top(이중 천장) 구조를 정확히 감지한다", () => {
    const bars: Bar[] = [];
    let day = 1;
    const addBar = (h: number, l: number, c: number) => {
      const date = `2026-02-${String(day++).padStart(2, "0")}`;
      bars.push(makeBar(date, c, h, l, c));
    };

    // 상승 구간
    for (let i = 0; i < 5; i++) addBar(80 + i * 4, 76 + i * 4, 78 + i * 4);
    // 고점 1 (약 120)
    addBar(120.5, 115, 120);
    addBar(118, 112, 114);
    // 중간 저점 (약 105)
    addBar(110, 104, 105);
    addBar(112, 106, 110);
    // 고점 2 (약 120)
    addBar(120.2, 116, 119.8);
    addBar(116, 110, 112);
    // 하락 이탈
    addBar(108, 102, 104);
    addBar(102, 96, 98);
    addBar(95, 90, 92);

    const analysis = analyzeChartPatterns(bars);
    expect(analysis.quality).toBe("MEASURED");
    const doubleTop = analysis.patterns.find((p) => p.name === "Double Top");
    expect(doubleTop).toBeDefined();
    expect(doubleTop?.direction).toBe("bearish");
  });
});

describe("chartPatternRoute", () => {
  const dummyEnv = {} as unknown as RuntimeEnv;

  it("POST 바 배열을 직접 전달받아 분석 결과를 반환한다", async () => {
    const bars = Array.from({ length: 30 }, (_, i) => ({
      date: `2026-03-${String((i % 25) + 1).padStart(2, "0")}`,
      open: 100 + i,
      high: 105 + i,
      low: 95 + i,
      close: 102 + i,
      volume: 10000,
    }));

    const res = await chartPatternRoute(dummyEnv, { symbol: "TEST", bars });
    expect(res.symbol).toBe("TEST");
    expect(res.quality).toBe("MEASURED");
    expect(res.orderPlaced).toBe(false);
    expect(Array.isArray(res.patterns)).toBe(true);
  });

  it("심볼도 바 데이터도 없으면 UNMEASURED 에러를 반환한다", async () => {
    const res = await chartPatternRoute(dummyEnv, {});
    expect(res.quality).toBe("UNMEASURED");
    expect(res.missing).toContain("SYMBOL_OR_BARS_REQUIRED");
    expect(res.orderPlaced).toBe(false);
  });
});
