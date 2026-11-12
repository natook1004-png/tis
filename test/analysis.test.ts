import { describe, expect, it } from "vitest";
import { calculateAlphaEntry } from "../src/analysis/alpha.js";
import { sampleBreakoutBars, type Bar } from "../src/analysis/bars.js";
import { aggregateUnderlyingExposure } from "../src/analysis/exposure.js";
import { calculateLegacyTisScore } from "../src/analysis/legacy-score.js";
import { backtest256Reversal, scan256Reversal } from "../src/analysis/reversal.js";
import { evaluateCondition, REVERSAL_CONFIRMATION } from "../src/conditions/dsl.js";

const fullScore = {
  comprehensiveV4: 100,
  upsideV2: 100,
  upsidePct: 100,
  momentum: 100,
  technical: 100,
  macro: 100,
};

describe("legacy TIS score", () => {
  it("scores a fully measured input", () => {
    const result = calculateLegacyTisScore(fullScore);
    expect(result.quality).toBe("MEASURED");
    expect(result.score).toBe(100);
    expect(result.expertScore).toBe(100);
  });

  it("does not turn a missing score into zero", () => {
    const empty = calculateLegacyTisScore({});
    expect(empty.score).toBeNull();
    expect(empty.quality).toBe("UNMEASURED");
    const partial = calculateLegacyTisScore({ momentum: 50 });
    expect(partial.score).toBeNull();
    expect(partial.quality).toBe("PARTIAL");
    expect(partial.missing).toContain("technical");
  });

  it("rejects an out-of-range factor instead of clamping it silently", () => {
    expect(() => calculateLegacyTisScore({ ...fullScore, technical: 140 })).toThrow(/TIS_SCORE_RANGE/);
  });
});

describe("256 reversal", () => {
  it("confirms the stated stack, base, rebreakout, and volume rule", () => {
    const bars = reversalBars();
    const result = scan256Reversal({ bars, underlyingSymbol: "NVDA", splitAdjusted: true });
    expect(result.signal).toBe("REVERSAL_CONFIRMED");
    expect(result.checks?.reversalStack).toBe(true);
    expect(result.checks?.base).toBe(true);
    expect(result.checks?.flatOrRising112).toBe(true);
    expect(result.checks?.reclaim).toBe(true);
    expect(result.checks?.volume).toBe(true);
    expect(result.checks?.improvingRs).toBeNull();
    expect(result.quality).toBe("PARTIAL");
    expect(result.metrics?.ma112).not.toBe(0);
    const backtest = backtest256Reversal(bars, { splitAdjusted: true });
    expect(backtest.ready).toBe(true);
    expect(backtest.confirmed).toBeGreaterThan(0);
    if (backtest.confirmedForwardMeasured === 0) expect(backtest.confirmedForwardPct).toBeNull();
  });

  it("reports short history as unmeasured", () => {
    const result = scan256Reversal({ bars: sampleBreakoutBars(20), splitAdjusted: true, underlyingSymbol: "NVDA" });
    expect(result.signal).toBe("INSUFFICIENT_DATA");
    expect(result.quality).toBe("UNMEASURED");
    expect(result.metrics).toBeNull();
    expect(result.checks).toBeNull();
  });

  it("does not score a leveraged wrapper as a clean reversal", () => {
    const result = scan256Reversal({ bars: reversalBars(), splitAdjusted: true, isLeveragedWrapper: true });
    expect(result.quality).toBe("UNMEASURED");
    expect(result.signal).toBe("INSUFFICIENT_DATA");
    expect(result.missing[0]).toContain("레버리지");
  });

  it("matches the condition DSL and leaves an unmeasured moving average null", () => {
    const bars = reversalBars();
    const confirmed = evaluateCondition(REVERSAL_CONFIRMATION, bars);
    expect(confirmed.value).toBe(true);
    const missing = evaluateCondition("SMA(close, 50) > 1", sampleBreakoutBars(10));
    expect(missing.value).toBeNull();
    expect(missing.quality).toBe("UNMEASURED");
    expect(evaluateCondition("close > 0 AND SMA(close, 50) > 1", sampleBreakoutBars(10)).value).toBeNull();
    expect(evaluateCondition("close > 0 OR SMA(close, 50) > 1", sampleBreakoutBars(10)).value).toBe(true);
    expect(evaluateCondition("close < 0 AND SMA(close, 50) > 1", sampleBreakoutBars(10)).value).toBe(false);
    expect(evaluateCondition("close / 0 > 1", sampleBreakoutBars(10)).value).toBeNull();
  });

  it("rejects executable syntax", () => {
    expect(() => evaluateCondition("eval(close)", sampleBreakoutBars(5))).toThrow(/UNKNOWN_FUNCTION/);
    expect(() => evaluateCondition("close.constructor", sampleBreakoutBars(5))).toThrow(/UNSUPPORTED_SYNTAX/);
    expect(() => evaluateCondition("close > 0; process.exit(1)", sampleBreakoutBars(5))).toThrow(/UNSUPPORTED_SYNTAX/);
  });

  it("keeps an empty forward return null", () => {
    const result = backtest256Reversal(sampleBreakoutBars(30), { splitAdjusted: true });
    expect(result.ready).toBe(false);
    expect(result.confirmedForwardPct).toBeNull();
  });
});

describe("alpha and exposure", () => {
  it("scores a supplied breakout instead of a zero", () => {
    const result = calculateAlphaEntry({
      bars: sampleBreakoutBars(),
      underlyingSymbol: "NVDA",
      splitAdjusted: true,
      relativeStrengthPct: 2,
      orderFlowImbalance: 0.2,
    });
    expect(result.quality).toBe("MEASURED");
    expect(result.score).toBeGreaterThan(0);
  });

  it("maps NVDL onto NVDA and leaves a missing amount unmeasured", () => {
    const mapped = aggregateUnderlyingExposure(
      [{ ticker: "NVDL", marketValueKrw: 1_000, leverageFactor: 2 }],
      { expectedHoldings: 1 },
    );
    expect(mapped.positions[0]?.underlyingSymbol).toBe("NVDA");
    expect(mapped.positions[0]?.economicExposureKrw).toBe(2_000);
    expect(mapped.quality).toBe("PARTIAL");
    const missing = aggregateUnderlyingExposure([{ ticker: "NVDL" }], { expectedHoldings: 1 });
    expect(missing.positions[0]?.economicExposureKrw).toBeNull();
    expect(missing.measuredSubsetGrossExposureKrw).toBeNull();
    expect(missing.grossExposureKrw).toBeNull();
  });

  it("rejects a duplicate position", () => {
    expect(() =>
      aggregateUnderlyingExposure([
        { ticker: "NVDA", securityType: "STOCK", lotId: "1" },
        { ticker: "NVDA", securityType: "STOCK", lotId: "1" },
      ]),
    ).toThrow(/DUPLICATE/);
  });
});

function reversalBars(): Bar[] {
  const start = Date.UTC(2024, 0, 2);
  const bars: Bar[] = [];
  for (let index = 0; index < 500; index += 1) {
    const close = index < 360 ? 300 - index * 0.4 : 100;
    bars.push({
      date: new Date(start + index * 86_400_000).toISOString(),
      open: close,
      high: close + 0.2,
      low: close - 0.2,
      close,
      volume: index === 499 ? 5_000 : 1_000,
    });
  }
  return bars;
}
