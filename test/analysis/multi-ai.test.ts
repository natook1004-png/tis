import { describe, expect, it } from "vitest";
import { analyzeMultiAi } from "../../src/analysis/multi-ai.js";
import type { Bar } from "../../src/analysis/bars.js";

function makeBars(count: number, trend: "up" | "down" | "flat"): Bar[] {
  const bars: Bar[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    if (trend === "up") price += 1;
    else if (trend === "down") price -= 1;
    bars.push({
      date: `2026-01-${String(i + 1).padStart(2, "0")}`,
      open: price - 0.5,
      high: price + 1,
      low: price - 1,
      close: price,
      volume: 10000,
    });
  }
  return bars;
}

describe("analyzeMultiAi", () => {
  it("봉 데이터가 부족하면 UNMEASURED 반환", () => {
    const res = analyzeMultiAi("AAPL", []);
    expect(res.quality).toBe("UNMEASURED");
    expect(res.consensus.stance).toBe("NEUTRAL");
    expect(res.perspectives).toHaveLength(0);
    expect(res.orderPlaced).toBe(false);
  });

  it("상승 추세 바에 대해 다중 AI 모델 평가 및 합의 도출", () => {
    const bars = makeBars(40, "up");
    const res = analyzeMultiAi("005930", bars);
    expect(res.quality).toBe("MEASURED");
    expect(res.perspectives.length).toBe(3);
    expect(res.perspectives.map((p) => p.modelId)).toEqual([
      "gpt-4o",
      "claude-3-5-sonnet",
      "gemini-1-5-pro",
    ]);
    expect(res.consensus.averageConfidence).toBeGreaterThanOrEqual(50);
    expect(["BULLISH", "BEARISH", "NEUTRAL", "DIVIDED"]).toContain(res.consensus.stance);
    expect(res.orderPlaced).toBe(false);
  });

  it("하락 추세 바에 대해 보수적/약세 스탠스 관측", () => {
    const bars = makeBars(40, "down");
    const res = analyzeMultiAi("TSLA", bars);
    expect(res.quality).toBe("MEASURED");
    const gpt = res.perspectives.find((p) => p.modelId === "gpt-4o");
    expect(gpt?.stance).toBe("BEARISH");
  });
});
