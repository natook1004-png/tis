import { describe, expect, it } from "vitest";
import { FSCORE_SIGNALS, scorePiotroskiFScore, type FScoreInput } from "../src/analysis/fscore.js";
// @ts-expect-error 레거시 JS(타입 없음). 대조 시험에만 쓴다.
import { scorePiotroskiFScore as legacyFScore } from "../legacy/younghak-ai/cloudflare/tis3-decision-engine.js";

// 9개 신호가 모두 1점인 기준 입력 (레거시 시험과 같은 값)
const allPass: FScoreInput = {
  current: { roa: 0.08, cfo: 120, netIncome: 90, leverage: 0.25, currentRatio: 2.0, sharesOutstanding: 100, grossMargin: 0.45, assetTurnover: 1.2 },
  prior: { roa: 0.04, leverage: 0.35, currentRatio: 1.5, sharesOutstanding: 100, grossMargin: 0.38, assetTurnover: 1.0 },
  priorFScore: 6,
};

describe("Piotroski F-Score", () => {
  it("scores 9 when every paper signal passes", () => {
    const r = scorePiotroskiFScore(allPass);
    expect(r.fScore).toBe(9);
    expect(r.deltaFScore).toBe(3);
    expect(r.quality).toBe("MEASURED");
    expect(r.orderPlaced).toBe(false);
  });

  // 논문 정의: 각 신호를 하나씩 실패시키면 정확히 그 신호만 0점이 되어 8점
  const flips: Record<string, (i: FScoreInput) => void> = {
    roaPositive: (i) => { i.current!.roa = -0.01; i.prior!.roa = -0.05; }, // ROA <= 0 (개선은 유지)
    cfoPositive: (i) => { i.current!.cfo = -10; i.current!.netIncome = -20; }, // CFO <= 0 (발생액은 유지)
    roaImproved: (i) => { i.prior!.roa = 0.09; },
    accrualQuality: (i) => { i.current!.cfo = 80; }, // CFO < 순이익
    leverageDown: (i) => { i.current!.leverage = 0.4; },
    liquidityUp: (i) => { i.current!.currentRatio = 1.4; },
    noDilution: (i) => { i.current!.sharesOutstanding = 110; },
    grossMarginUp: (i) => { i.current!.grossMargin = 0.3; },
    assetTurnoverUp: (i) => { i.current!.assetTurnover = 0.9; },
  };
  for (const name of FSCORE_SIGNALS) {
    it(`fails only ${name} when that paper condition fails`, () => {
      const input = structuredClone(allPass);
      flips[name]!(input);
      const r = scorePiotroskiFScore(input);
      expect(r.fScore).toBe(8);
      expect(r.signals[name]).toEqual({ measured: true, pass: false });
      for (const other of FSCORE_SIGNALS) if (other !== name) expect(r.signals[other].pass).toBe(true);
    });
  }

  it("never turns missing data into zero", () => {
    const empty = scorePiotroskiFScore({});
    expect(empty.fScore).toBeNull();
    expect(empty.normalizedScore).toBeNull();
    expect(empty.quality).toBe("UNMEASURED");
    const noPrior = scorePiotroskiFScore({ current: allPass.current });
    expect(noPrior.measuredSignals).toBe(3); // ROA>0, CFO>0, 발생액만 측정 가능
    expect(noPrior.fScore).toBeNull();
    expect(noPrior.quality).toBe("UNMEASURED");
    const blank = scorePiotroskiFScore({ current: { ...allPass.current, roa: "" }, prior: allPass.prior });
    expect(blank.signals.roaPositive.measured).toBe(false);
    expect(blank.quality).toBe("PARTIAL");
  });

  it("keeps the legacy no-debt rule (0 -> 0 is not a decrease) until the owner decides", () => {
    const input = structuredClone(allPass);
    input.current!.leverage = 0;
    input.prior!.leverage = 0;
    expect(scorePiotroskiFScore(input).signals.leverageDown.pass).toBe(false);
  });

  it("matches the legacy Younghak AI engine on 2,000 random inputs", () => {
    let seed = 20261114;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = (lo: number, hi: number) => {
      const r = rnd();
      if (r < 0.06) return null; // 빠진 값
      if (r < 0.1) return "";
      if (r < 0.14) return lo; // 같은 값(경계)
      return lo + rnd() * (hi - lo);
    };
    const period = () => ({
      roa: pick(-0.1, 0.2), cfo: pick(-50, 200), netIncome: pick(-50, 200), leverage: pick(0, 1),
      currentRatio: pick(0.5, 3), sharesOutstanding: pick(90, 110), grossMargin: pick(0.1, 0.6), assetTurnover: pick(0.5, 2),
    });
    for (let k = 0; k < 2000; k++) {
      const input = { current: period(), prior: period(), priorFScore: rnd() < 0.5 ? Math.floor(rnd() * 10) : null };
      const a = scorePiotroskiFScore(input as FScoreInput);
      const b = legacyFScore(input);
      expect([a.fScore, a.partialPoints, a.measuredSignals, a.normalizedScore, a.deltaFScore, a.quality]).toEqual([
        b.fScore, b.partialPoints, b.measuredSignals, b.normalizedScore, b.deltaFScore, b.quality,
      ]);
      expect(a.signals).toEqual(b.signals);
    }
  });
});
