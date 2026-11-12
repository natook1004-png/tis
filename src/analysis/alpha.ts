import { normalizeBars, type Bar } from "./bars.js";
import { clamp, finiteNumber, mean, round, upper, type Quality } from "../number.js";

const rangePct = (bars: readonly Bar[]): number | null => {
  const last = bars.at(-1);
  if (!bars.length || !last || last.close <= 0) return null;
  const high = Math.max(...bars.map((bar) => bar.high));
  const low = Math.min(...bars.map((bar) => bar.low));
  return ((high - low) / last.close) * 100;
};

export function calculateAlphaEntry(input: Record<string, unknown> = {}) {
  const underlying = upper(input.underlyingSymbol || input.ticker);
  const normalized = normalizeBars(input.bars ?? []);
  const baseline = {
    engine: "TIS5_ALPHA_ENTRY",
    underlyingSymbol: underlying,
    score: null as number | null,
    quality: "UNMEASURED" as Quality,
    status: "WAIT_NO_SIGNAL",
    ruleStatus: "PROVISIONAL_WEIGHTS_NOT_CANONICAL",
    dataAsOf: normalized.bars.at(-1)?.date ?? null,
    missing: [] as string[],
    barCount: normalized.bars.length,
    coverage: null as number | null,
    metrics: null as Record<string, number | null> | null,
    components: null as Record<string, number | null> | null,
  };
  if (normalized.error) return { ...baseline, missing: [normalized.error] };
  const bars = normalized.bars;
  if (bars.length < 61) return { ...baseline, missing: ["수정일봉 61개 필요"] };
  if (input.splitAdjusted !== true) return { ...baseline, missing: ["수정주가 확인 필요"] };
  if (!underlying) return { ...baseline, missing: ["기초자산 티커 필요"] };
  const last = bars.at(-1);
  const previous = bars.at(-2);
  if (!last || !previous) return { ...baseline, missing: ["수정일봉 61개 필요"] };
  const ma20 = mean(bars.slice(-20).map((bar) => bar.close));
  const ma50 = mean(bars.slice(-50).map((bar) => bar.close));
  const priorVolume = mean(bars.slice(-21, -1).map((bar) => bar.volume));
  if (ma20 === null || ma50 === null) return { ...baseline, missing: ["이동평균 계산 불가"] };
  const priorHigh20 = Math.max(...bars.slice(-21, -1).map((bar) => bar.high));
  const trend = last.close > ma20 && ma20 >= ma50 ? 100 : last.close > ma50 ? 65 : 20;
  const breakout = last.close > priorHigh20 ? 100 : last.close >= priorHigh20 * 0.98 ? 60 : 20;
  const range5 = rangePct(bars.slice(-5));
  const range20 = rangePct(bars.slice(-20));
  const range60 = rangePct(bars.slice(-60));
  if (range5 === null || range20 === null || range60 === null) return { ...baseline, missing: ["변동폭 계산 불가"] };
  const contraction = range5 < range20 && range20 < range60 ? 100 : range5 < range20 ? 65 : 20;
  const volumeRatio = priorVolume && priorVolume > 0 ? last.volume / priorVolume : null;
  const volume =
    volumeRatio === null
      ? null
      : last.close > (last.open ?? previous.close) && volumeRatio >= 1.5
        ? 100
        : volumeRatio >= 1.2
          ? 70
          : volumeRatio >= 0.8
            ? 45
            : 15;
  const relative = finiteNumber(input.relativeStrengthPct);
  const relativeStrength = relative === null ? null : clamp(50 + relative * 5, 0, 100);
  const flow = finiteNumber(input.orderFlowImbalance);
  const flowScore = flow === null ? null : clamp(50 + flow * 50, 0, 100);
  const weights: Record<string, number> = {
    trend: 25,
    breakout: 20,
    contraction: 15,
    relativeStrength: 15,
    volume: 15,
    flow: 10,
  };
  const parts: Record<string, number | null> = {
    trend,
    breakout,
    contraction,
    relativeStrength,
    volume,
    flow: flowScore,
  };
  let observed = 0;
  let weighted = 0;
  for (const [key, weight] of Object.entries(weights)) {
    const part = parts[key];
    if (part !== null && part !== undefined) {
      weighted += part * weight;
      observed += weight;
    }
  }
  const coverage = observed / 100;
  const quality: Quality = coverage === 1 ? "MEASURED" : coverage >= 0.8 ? "PARTIAL" : "UNMEASURED";
  const score = quality === "UNMEASURED" || observed === 0 ? null : round(weighted / observed, 2);
  const status =
    score === null
      ? "WAIT_NO_SIGNAL"
      : score >= 80 && breakout === 100
        ? "STRONG_BUY_SETUP"
        : score >= 70
          ? "BUY_CANDIDATE"
          : score >= 55
            ? "WATCH_CONFIRMATION"
            : "WAIT_NO_SIGNAL";
  return {
    ...baseline,
    quality,
    score,
    status,
    coverage: round(coverage, 4),
    metrics: {
      ma20: round(ma20),
      ma50: round(ma50),
      priorHigh20: round(priorHigh20),
      rv20: volumeRatio === null ? null : round(volumeRatio),
      range5Pct: round(range5),
      range20Pct: round(range20),
      range60Pct: round(range60),
    },
    components: parts,
    missing: Object.entries(parts)
      .filter(([, value]) => value === null)
      .map(([key]) => key),
    dataAsOf: last.date,
  };
}
