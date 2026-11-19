import type { Quality } from "../number.js";

export type Regime = "risk-on" | "neutral" | "risk-off" | "UNMEASURED";

/** Documented cutoffs. Units match the FRED/Yahoo series used by the panel. */
export const REGIME_THRESHOLDS = {
  vixRiskOnBelow: 16,
  vixRiskOffAbove: 25,
  curveRiskOnAtLeast: 0.5,
  curveRiskOffBelow: 0,
  hyRiskOnBelow: 3.5,
  hyRiskOffAbove: 5.5,
  liquidityChangeRiskOnAtLeast: 1,
  liquidityChangeRiskOffAtMost: -1,
  drawdownRiskOnAbove: -5,
  drawdownRiskOffBelow: -15,
  usdKrwChangeRiskOnAtMost: -1,
  usdKrwChangeRiskOffAtLeast: 1,
  overallRiskOnAtLeast: 0.34,
  overallRiskOffAtMost: -0.34,
} as const;

const SCORE: Record<Exclude<Regime, "UNMEASURED">, number> = {
  "risk-on": 1,
  neutral: 0,
  "risk-off": -1,
};

export function classifyVix(value: number | null): Regime {
  if (value === null) return "UNMEASURED";
  if (value < REGIME_THRESHOLDS.vixRiskOnBelow) return "risk-on";
  if (value > REGIME_THRESHOLDS.vixRiskOffAbove) return "risk-off";
  return "neutral";
}

export function classifyCurve(spread: number | null): Regime {
  if (spread === null) return "UNMEASURED";
  if (spread >= REGIME_THRESHOLDS.curveRiskOnAtLeast) return "risk-on";
  if (spread < REGIME_THRESHOLDS.curveRiskOffBelow) return "risk-off";
  return "neutral";
}

export function classifyHighYield(spread: number | null): Regime {
  if (spread === null) return "UNMEASURED";
  if (spread < REGIME_THRESHOLDS.hyRiskOnBelow) return "risk-on";
  if (spread > REGIME_THRESHOLDS.hyRiskOffAbove) return "risk-off";
  return "neutral";
}

export function classifyLiquidityChange(changePct: number | null): Regime {
  if (changePct === null) return "UNMEASURED";
  if (changePct >= REGIME_THRESHOLDS.liquidityChangeRiskOnAtLeast) return "risk-on";
  if (changePct <= REGIME_THRESHOLDS.liquidityChangeRiskOffAtMost) return "risk-off";
  return "neutral";
}

export function classifyDrawdown(drawdownPct: number | null): Regime {
  if (drawdownPct === null) return "UNMEASURED";
  if (drawdownPct > REGIME_THRESHOLDS.drawdownRiskOnAbove) return "risk-on";
  if (drawdownPct < REGIME_THRESHOLDS.drawdownRiskOffBelow) return "risk-off";
  return "neutral";
}

export function classifyUsdKrwChange(changePct: number | null): Regime {
  if (changePct === null) return "UNMEASURED";
  if (changePct <= REGIME_THRESHOLDS.usdKrwChangeRiskOnAtMost) return "risk-on";
  if (changePct >= REGIME_THRESHOLDS.usdKrwChangeRiskOffAtLeast) return "risk-off";
  return "neutral";
}

export function overallRegime(regimes: readonly Regime[]): { score: number | null; label: Regime; measured: number; quality: Quality } {
  const measured = regimes.filter((regime) => regime !== "UNMEASURED") as Exclude<Regime, "UNMEASURED">[];
  if (!measured.length) return { score: null, label: "UNMEASURED", measured: 0, quality: "UNMEASURED" };
  const score = measured.reduce((sum, regime) => sum + SCORE[regime], 0) / measured.length;
  const label: Regime =
    score >= REGIME_THRESHOLDS.overallRiskOnAtLeast ? "risk-on" : score <= REGIME_THRESHOLDS.overallRiskOffAtMost ? "risk-off" : "neutral";
  return {
    score: Math.round(score * 1000) / 1000,
    label,
    measured: measured.length,
    quality: measured.length === regimes.length ? "MEASURED" : "PARTIAL",
  };
}

export function regimeKo(regime: Regime): string {
  if (regime === "risk-on") return "위험선호";
  if (regime === "risk-off") return "위험회피";
  if (regime === "neutral") return "중립";
  return "미측정";
}
