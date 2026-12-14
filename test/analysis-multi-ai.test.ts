import { describe, expect, it } from "vitest";
import { calculateMultiAiAnalysis } from "../src/analysis-multi-ai.js";
import type { Bar } from "../src/analysis/bars.js";

function makeBars(count: number, trend: "up" | "down" | "flat"): Bar[] {
  const bars: Bar[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    if (trend === "up") price += 1.5;
    else if (trend === "down") price -= 1.5;
    const date = new Date(Date.now() - (count - i) * 86400000).toISOString().slice(0, 10);
    bars.push({
      date,
      open: price - 0.5,
      high: price + 1,
      low: price - 1,
      close: price,
      volume: 10000 + i * 100,
    });
  }
  return bars;
}

describe("calculateMultiAiAnalysis", () => {
  it("종목이 없을 때 UNMEASURED를 반환한다", () => {
    const res = calculateMultiAiAnalysis("", []);
    expect(res.quality).toBe("UNMEASURED");
    expect(res.missing).toContain("SYMBOL_REQUIRED");
    expect(res.orderPlaced).toBe(false);
  });

  it("봉 개수가 부족하면 PARTIAL을 반환한다", () => {
    const bars = makeBars(3, "up");
    const res = calculateMultiAiAnalysis("AAPL", bars);
    expect(res.quality).toBe("PARTIAL");
    expect(res.missing).toContain("INSUFFICIENT_BARS");
  });

  it("충분한 봉이 있으면 3가지 AI 모델의 분석과 컨센서스를 생성한다", () => {
    const bars = makeBars(30, "up");
    const res = calculateMultiAiAnalysis("NVDA", bars);
    expect(res.quality).toBe("MEASURED");
    expect(res.symbol).toBe("NVDA");
    expect(res.models.length).toBe(3);
    expect(res.models.map((m) => m.modelId)).toEqual(["gpt-4", "claude-3-sonnet", "gemini-1-5-pro"]);
    expect(res.consensus.averageScore).toBeGreaterThan(0);
    expect(res.consensus.agreementPct).toBeGreaterThanOrEqual(33);
    expect(res.orderPlaced).toBe(false);
  });
});
