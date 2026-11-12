import { averageFromPrefix, prefixSums, simpleMovingAverage } from "../indicators/series.js";
import { finiteNumber, mean, round, upper, type Quality } from "../number.js";
import { normalizeBars, type Bar } from "./bars.js";

const MIN_BARS = 468;
const HOLD_DAYS = 20;

type Checks = {
  reversalStack: boolean | null;
  base: boolean | null;
  flatOrRising112: boolean | null;
  reclaim: boolean | null;
  volume: boolean | null;
  improvingRs: boolean | null;
  positiveFlow: boolean | null;
};

const rangePct = (bars: readonly Bar[]): number | null => {
  const last = bars.at(-1);
  if (!bars.length || !last || last.close <= 0) return null;
  const high = Math.max(...bars.map((bar) => bar.high));
  const low = Math.min(...bars.map((bar) => bar.low));
  return ((high - low) / last.close) * 100;
};

const realizedVolPct = (bars: readonly Bar[]): number | null => {
  if (bars.length < 21) return null;
  const returns: number[] = [];
  for (let index = bars.length - 20; index < bars.length; index += 1) {
    const previous = bars[index - 1];
    const current = bars[index];
    if (!previous || !current || previous.close <= 0) return null;
    returns.push((current.close / previous.close - 1) * 100);
  }
  const average = mean(returns);
  if (average === null) return null;
  const variance = returns.reduce((sum, value) => sum + (value - average) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance);
};

function checksAt(bars: readonly Bar[], input: Record<string, unknown>, endExclusive: number): {
  checks: Checks;
  metrics: Record<string, number | null>;
} | null {
  if (endExclusive < MIN_BARS) return null;
  const closes = bars.slice(0, endExclusive).map((bar) => bar.close);
  const ma112 = simpleMovingAverage(closes, 112);
  const ma224 = simpleMovingAverage(closes, 224);
  const ma448 = simpleMovingAverage(closes, 448);
  const ma112Prior = simpleMovingAverage(closes, 112, 20);
  const previous112 = simpleMovingAverage(closes, 112, 1);
  const last = bars[endExclusive - 1];
  const previous = bars[endExclusive - 2];
  if (
    ma112 === null ||
    ma224 === null ||
    ma448 === null ||
    ma112Prior === null ||
    previous112 === null ||
    !last ||
    !previous
  ) {
    return null;
  }
  const window = bars.slice(endExclusive - 20, endExclusive);
  const baseRange = rangePct(window);
  const priorVolumes = bars.slice(endExclusive - 21, endExclusive - 1).map((bar) => bar.volume);
  const averageVolume = mean(priorVolumes);
  const relativeNow = finiteNumber(input.relativeStrengthPct);
  const relativePrior = finiteNumber(input.previousRelativeStrengthPct);
  const flow = finiteNumber(input.orderFlowImbalance);
  const volume = averageVolume === null || averageVolume === 0 ? null : last.volume >= averageVolume * 1.2;
  return {
    checks: {
      reversalStack: ma112 < ma224 && ma224 < ma448,
      base: baseRange === null ? null : baseRange <= 25,
      flatOrRising112: ma112 >= ma112Prior * 0.99,
      reclaim: previous.close <= previous112 && last.close >= ma112,
      volume,
      improvingRs: relativeNow === null || relativePrior === null ? null : relativeNow > relativePrior,
      positiveFlow: flow === null ? null : flow > 0,
    },
    metrics: {
      ma112: round(ma112),
      ma224: round(ma224),
      ma448: round(ma448),
      ma112Prior20: round(ma112Prior),
      base20RangePct: baseRange === null ? null : round(baseRange),
      realizedVol20Pct: roundOrNull(realizedVolPct(bars.slice(0, endExclusive))),
      volumeRatio: averageVolume && averageVolume > 0 ? round(last.volume / averageVolume) : null,
    },
  };
}

const roundOrNull = (value: number | null): number | null => (value === null ? null : round(value));

const REQUIRED = ["reversalStack", "base", "flatOrRising112", "reclaim", "volume"] as const;

export function scan256Reversal(input: Record<string, unknown> = {}) {
  const underlying = upper(input.underlyingSymbol || input.ticker);
  const normalized = normalizeBars(input.bars ?? []);
  const baseline = {
    engine: "TIS5_256_REVERSAL",
    underlyingSymbol: underlying,
    quality: "UNMEASURED" as Quality,
    signal: "INSUFFICIENT_DATA",
    ruleStatus: "OBSERVATION_PLUS_REBREAKOUT_AND_VOLUME",
    missing: [] as string[],
    barCount: normalized.bars.length,
    checks: null as Checks | null,
    metrics: null as Record<string, number | null> | null,
    dataAsOf: null as string | null,
  };
  if (input.isLeveragedWrapper === true) {
    return { ...baseline, missing: ["레버리지 상품이 아니라 1배 기초자산으로 계산"] };
  }
  if (normalized.error) return { ...baseline, missing: [normalized.error] };
  if (input.splitAdjusted !== true) return { ...baseline, missing: ["수정주가 확인 필요"] };
  const bars = normalized.bars;
  if (bars.length < MIN_BARS) return { ...baseline, missing: ["448일선과 기울기용 수정일봉 468개 필요"] };
  const measured = checksAt(bars, input, bars.length);
  if (!measured) return { ...baseline, missing: ["이동평균 계산 불가"] };
  const supplementalMissing = (["improvingRs", "positiveFlow"] as const).filter((key) => measured.checks[key] === null);
  const requiredMissing = REQUIRED.filter((key) => measured.checks[key] === null);
  const missing = [...requiredMissing, ...supplementalMissing];
  const observation = measured.checks.reversalStack === true && measured.checks.base === true && measured.checks.flatOrRising112 === true;
  const confirmed =
    observation &&
    measured.checks.reclaim === true &&
    measured.checks.volume === true &&
    requiredMissing.length === 0;
  const quality: Quality = requiredMissing.length ? (requiredMissing.length === REQUIRED.length ? "UNMEASURED" : "PARTIAL") : supplementalMissing.length ? "PARTIAL" : "MEASURED";
  return {
    ...baseline,
    quality,
    signal: confirmed ? "REVERSAL_CONFIRMED" : observation ? "REVERSAL_WATCH" : "NO_256_REVERSAL",
    missing,
    checks: measured.checks,
    metrics: measured.metrics,
    dataAsOf: bars.at(-1)?.date ?? null,
  };
}

export function backtest256Reversal(
  bars: readonly Bar[],
  input: {
    splitAdjusted?: boolean;
    isLeveragedWrapper?: boolean;
    relativeStrengthPct?: number | null;
    previousRelativeStrengthPct?: number | null;
    orderFlowImbalance?: number | null;
  } = {},
) {
  const empty = {
    ready: false,
    testedDays: 0,
    confirmed: 0,
    watch: 0,
    none: 0,
    unmeasured: 0,
    hits: [] as { date: string; signal: string; close: number; forwardPct: number | null }[],
    confirmedForwardPct: null as number | null,
    confirmedForwardMeasured: 0,
    holdDays: HOLD_DAYS,
  };
  if (bars.length < MIN_BARS) return empty;
  const closes = bars.map((bar) => bar.close);
  const closePrefix = prefixSums(closes);
  const volumePrefix = prefixSums(bars.map((bar) => bar.volume));
  let confirmed = 0;
  let watch = 0;
  let none = 0;
  let unmeasured = 0;
  const hits = [];
  for (let end = MIN_BARS; end <= bars.length; end += 1) {
    const lastDay = end === bars.length;
    const signalInput: Record<string, unknown> = {
      bars: bars.slice(0, end),
      splitAdjusted: input.splitAdjusted === true,
      isLeveragedWrapper: input.isLeveragedWrapper === true,
      relativeStrengthPct: lastDay ? (input.relativeStrengthPct ?? null) : null,
      previousRelativeStrengthPct: lastDay ? (input.previousRelativeStrengthPct ?? null) : null,
      orderFlowImbalance: lastDay ? (input.orderFlowImbalance ?? null) : null,
    };
    const fast = fastSignal(bars, closePrefix, volumePrefix, end, signalInput);
    const result = fast ?? scan256Reversal(signalInput);
    if (result.signal === "REVERSAL_CONFIRMED") confirmed += 1;
    else if (result.signal === "REVERSAL_WATCH") watch += 1;
    else if (result.signal === "NO_256_REVERSAL") none += 1;
    else unmeasured += 1;
    if (result.signal !== "REVERSAL_CONFIRMED" && result.signal !== "REVERSAL_WATCH") continue;
    const close = bars[end - 1]?.close;
    const future = bars[end - 1 + HOLD_DAYS];
    if (close === undefined) continue;
    hits.push({
      date: (bars[end - 1]?.date ?? "").slice(0, 10),
      signal: result.signal,
      close: round(close),
      forwardPct: future && close > 0 ? round((future.close / close - 1) * 100, 2) : null,
    });
  }
  const confirmedReturns = hits.filter((hit) => hit.signal === "REVERSAL_CONFIRMED" && hit.forwardPct !== null);
  return {
    ...empty,
    ready: true,
    testedDays: bars.length - MIN_BARS + 1,
    confirmed,
    watch,
    none,
    unmeasured,
    hits,
    confirmedForwardPct: confirmedReturns.length
      ? round(confirmedReturns.reduce((sum, hit) => sum + (hit.forwardPct ?? 0), 0) / confirmedReturns.length, 2)
      : null,
    confirmedForwardMeasured: confirmedReturns.length,
  };
}

function fastSignal(
  bars: readonly Bar[],
  closePrefix: readonly number[],
  volumePrefix: readonly number[],
  end: number,
  input: Record<string, unknown>,
) {
  if (input.isLeveragedWrapper === true || input.splitAdjusted !== true) return null;
  const ma112 = averageFromPrefix(closePrefix, 112, end);
  const ma224 = averageFromPrefix(closePrefix, 224, end);
  const ma448 = averageFromPrefix(closePrefix, 448, end);
  const ma112Prior = averageFromPrefix(closePrefix, 112, end - 20);
  const previous112 = averageFromPrefix(closePrefix, 112, end - 1);
  const last = bars[end - 1];
  const previous = bars[end - 2];
  if (ma112 === null || ma224 === null || ma448 === null || ma112Prior === null || previous112 === null || !last || !previous) {
    return null;
  }
  let high = Number.NEGATIVE_INFINITY;
  let low = Number.POSITIVE_INFINITY;
  for (let index = end - 20; index < end; index += 1) {
    const bar = bars[index];
    if (!bar) return null;
    high = Math.max(high, bar.high);
    low = Math.min(low, bar.low);
  }
  const baseRange = last.close > 0 ? ((high - low) / last.close) * 100 : null;
  const volumeStart = end - 21;
  const volumeEnd = end - 1;
  const averageVolume =
    volumeEnd > volumeStart ? ((volumePrefix[volumeEnd] ?? 0) - (volumePrefix[volumeStart] ?? 0)) / (volumeEnd - volumeStart) : null;
  const relativeNow = finiteNumber(input.relativeStrengthPct);
  const relativePrior = finiteNumber(input.previousRelativeStrengthPct);
  const flow = finiteNumber(input.orderFlowImbalance);
  const checks: Checks = {
    reversalStack: ma112 < ma224 && ma224 < ma448,
    base: baseRange === null ? null : baseRange <= 25,
    flatOrRising112: ma112 >= ma112Prior * 0.99,
    reclaim: previous.close <= previous112 && last.close >= ma112,
    volume: averageVolume === null || averageVolume === 0 ? null : last.volume >= averageVolume * 1.2,
    improvingRs: relativeNow === null || relativePrior === null ? null : relativeNow > relativePrior,
    positiveFlow: flow === null ? null : flow > 0,
  };
  const requiredMissing = REQUIRED.filter((key) => checks[key] === null);
  const observation = checks.reversalStack === true && checks.base === true && checks.flatOrRising112 === true;
  const confirmed = observation && checks.reclaim === true && checks.volume === true && requiredMissing.length === 0;
  return {
    signal: confirmed ? "REVERSAL_CONFIRMED" : observation ? "REVERSAL_WATCH" : "NO_256_REVERSAL",
  };
}

export const REVERSAL_MIN_BARS = MIN_BARS;
