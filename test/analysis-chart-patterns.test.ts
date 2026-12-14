import { describe, expect, it } from "vitest";
import { detectChartPatterns } from "../src/analysis/chart-patterns.js";
import { patternAnalysisRoute } from "../src/analysis-patterns-route.js";
import type { Bar } from "../src/analysis/bars.js";

describe("Chart Pattern Detection Engine", () => {
  it("봉 데이터가 부족하면 UNMEASURED를 반환한다", () => {
    const result = detectChartPatterns([]);
    expect(result.quality).toBe("UNMEASURED");
    expect(result.missing).toContain("INSUFFICIENT_BARS_FOR_PATTERNS");
    expect(result.patterns).toHaveLength(0);
  });

  it("Double Bottom (이중 바닥) 패턴을 정확히 감지한다", () => {
    // W자 형태의 가격 모의 바 생성 (25봉)
    const bars: Bar[] = [];
    const prices = [
      100, 95, 90, 85, 80, // 하락
      82, 85, 88, 90, 89, // 1차 반등
      86, 83, 80.5, 81, 84, // 2차 저점 형성 (비슷한 바닥)
      88, 91, 93, 95, 96, // 넥라인 돌파
    ];

    for (let i = 0; i < prices.length; i++) {
      const p = prices[i];
      bars.push({
        date: `2026-01-${String(i + 1).padStart(2, "0")}`,
        open: p - 0.5,
        high: p + 1.0,
        low: p - 1.0,
        close: p,
        volume: 1000 + i * 50,
      });
    }

    const result = detectChartPatterns(bars);
    expect(result.quality).toBe("MEASURED");
    const doubleBottom = result.patterns.find((p) => p.name === "DOUBLE_BOTTOM");
    expect(doubleBottom).toBeDefined();
    expect(doubleBottom?.type).toBe("BULLISH");
    expect(doubleBottom?.confidence).toBeGreaterThan(60);
    expect(result.summary.bias).toBe("BULLISH");
    expect(result.summary.primaryPattern).toBe("DOUBLE_BOTTOM");
  });

  it("Double Top (이중 천장) 패턴을 정확히 감지한다", () => {
    // M자 형태의 가격 모의 바 생성
    const bars: Bar[] = [];
    const prices = [
      70, 75, 80, 85, 90, // 상승
      88, 85, 83, 85, 87, // 넥라인 조정
      90.2, 89, 87, 84, 81, // 2차 고점 후 하락
      79, 78, 76, 75, 74,
    ];

    for (let i = 0; i < prices.length; i++) {
      const p = prices[i];
      bars.push({
        date: `2026-02-${String(i + 1).padStart(2, "0")}`,
        open: p - 0.5,
        high: p + 1.0,
        low: p - 1.0,
        close: p,
        volume: 2000,
      });
    }

    const result = detectChartPatterns(bars);
    const doubleTop = result.patterns.find((p) => p.name === "DOUBLE_TOP");
    expect(doubleTop).toBeDefined();
    expect(doubleTop?.type).toBe("BEARISH");
    expect(result.summary.bias).toBe("BEARISH");
  });

  it("Bull Flag (상승 깃발형) 패턴을 감지한다", () => {
    // 5봉 급등 후 좁은 횡보
    const bars: Bar[] = [];
    const prices = [
      50, 52, 55, 58, 62, // +24% 폴(pole)
      61.5, 61, 60.8, 61.2, 61.0, // 플래그(flag) 박스권
      61.4, 61.6, 62.1, 62.3, 62.5,
    ];

    for (let i = 0; i < prices.length; i++) {
      const p = prices[i];
      bars.push({
        date: `2026-03-${String(i + 1).padStart(2, "0")}`,
        open: p - 0.2,
        high: p + 0.5,
        low: p - 0.5,
        close: p,
        volume: 3000,
      });
    }

    const result = detectChartPatterns(bars);
    const bullFlag = result.patterns.find((p) => p.name === "BULL_FLAG");
    expect(bullFlag).toBeDefined();
    expect(bullFlag?.type).toBe("BULLISH");
  });

  it("patternAnalysisRoute 엔드포인트 핸들러가 정상 응답하고 주문을 내지 않는다", async () => {
    const fakeEnv = { TIS_CACHE: { get: async () => null, put: async () => {} } } as any;
    const mockBars = Array.from({ length: 20 }, (_, i) => ({
      date: `2026-04-${String(i + 1).padStart(2, "0")}`,
      open: 100 + i,
      high: 102 + i,
      low: 99 + i,
      close: 101 + i,
      volume: 1000,
    }));

    const res = await patternAnalysisRoute(fakeEnv, {
      body: { symbol: "TEST", bars: mockBars },
    });

    expect(res.orderPlaced).toBe(false);
    expect(res.symbol).toBe("TEST");
    expect(res.patterns).toBeDefined();
    expect(res.summary).toBeDefined();
  });
});
