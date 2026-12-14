import { describe, expect, it } from "vitest";
import { sampleBreakoutBars } from "../src/analysis/bars.js";
import { computeSelectedIndicators } from "../src/analysis/selective.js";
import { indicatorsFromBars } from "../src/analysis/surge.js";

describe("computeSelectedIndicators", () => {
  const bars = sampleBreakoutBars(80);
  const full = indicatorsFromBars(bars);

  it("returns only the requested keys, with the same values as the full set", () => {
    const result = computeSelectedIndicators(bars, ["ret1", "rsi14"]);
    expect(Object.keys(result)).toEqual(["ret1", "rsi14"]);
    expect(result.ret1).toBe(full.ret1);
    expect(result.rsi14).toBe(full.rsi14);
  });

  it("falls back to the full set for an empty or unknown selection", () => {
    expect(computeSelectedIndicators(bars, [])).toEqual(full);
    expect(computeSelectedIndicators(bars, ["no-such-indicator"])).toEqual(full);
  });

  it("deduplicates repeated keys", () => {
    expect(Object.keys(computeSelectedIndicators(bars, ["ret1", "ret1"]))).toEqual(["ret1"]);
  });
});
