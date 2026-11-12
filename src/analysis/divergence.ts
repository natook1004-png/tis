import { TIS5_UNDERLYING_MAP } from "./exposure.js";
import type { Bar } from "./bars.js";
import { finiteNumber, round, upper, type Quality } from "../number.js";

/**
 * Daily objectives copied from widely published fund descriptions.
 * They are research defaults, not an issuer audit. Unknown products stay null.
 */
export const PUBLISHED_LEVERAGE: Record<string, number> = {
  NVDL: 2,
  TSLL: 2,
  AMDL: 2,
  MSTX: 2,
  TQQQ: 3,
  SPXL: 3,
  SOXL: 3,
  UDOW: 3,
  URTY: 3,
  TECL: 3,
  KORU: 3,
  CURE: 3,
  JNUG: 2,
};

export type DivergenceFlag = "UNMEASURED" | "NONE" | "ABNORMAL_GAP" | "ABNORMAL_GAP_DURING_DROP";

export type DivergenceDay = {
  date: string;
  etfReturnPct: number | null;
  underlyingReturnPct: number | null;
  indexDrawdownPct: number | null;
  gapPct: number | null;
  zScore: number | null;
  abnormal: boolean | null;
  sharpUnderlyingDrop: boolean | null;
  sharpIndexDrawdown: boolean | null;
  flag: DivergenceFlag;
  missing: string[];
};

export type DivergenceResult = {
  engine: "TIS_LEVERAGED_DIVERGENCE";
  symbol: string;
  underlyingSymbol: string | null;
  leverageFactor: number | null;
  leverageQuality: Quality;
  leverageSource: string | null;
  mappingQuality: string;
  window: number;
  zThreshold: number;
  dropThresholdPct: number;
  quality: Quality;
  missing: string[];
  days: DivergenceDay[];
  latest: DivergenceDay | null;
  abnormalCount: number | null;
  dropFlagCount: number | null;
  /** This payload never places or authorizes an order. */
  feedsAutoTrading: false;
};

const dayKey = (value: string): string => value.slice(0, 10);

export function resolveLeveragedPair(symbol: unknown, leverageOverride: unknown, underlyingOverride: unknown) {
  const ticker = upper(symbol);
  const mapped = TIS5_UNDERLYING_MAP[ticker];
  const underlying = upper(underlyingOverride) || mapped?.symbol || null;
  const override = finiteNumber(leverageOverride);
  if (leverageOverride !== undefined && leverageOverride !== null && leverageOverride !== "") {
    if (override === null || override <= 0) {
      return {
        symbol: ticker,
        underlyingSymbol: underlying,
        leverageFactor: null as number | null,
        leverageQuality: "UNMEASURED" as Quality,
        leverageSource: null as string | null,
        mappingQuality: mapped?.confidence ?? (underlying ? "CALLER_PROVIDED" : "UNMEASURED"),
        missing: ["INVALID_LEVERAGE"],
      };
    }
    return {
      symbol: ticker,
      underlyingSymbol: underlying,
      leverageFactor: override,
      leverageQuality: "MEASURED" as Quality,
      leverageSource: "CALLER_PROVIDED",
      mappingQuality: mapped?.confidence ?? "CALLER_PROVIDED",
      missing: [] as string[],
    };
  }
  const published = PUBLISHED_LEVERAGE[ticker];
  if (published === undefined || !underlying) {
    return {
      symbol: ticker,
      underlyingSymbol: underlying,
      leverageFactor: null,
      leverageQuality: "UNMEASURED" as Quality,
      leverageSource: null,
      mappingQuality: mapped?.confidence ?? "UNMEASURED",
      missing: [published === undefined ? "LEVERAGE_UNMEASURED" : "UNDERLYING_UNMEASURED"],
    };
  }
  return {
    symbol: ticker,
    underlyingSymbol: underlying,
    leverageFactor: published,
    leverageQuality: "PARTIAL" as Quality,
    leverageSource: "PUBLISHED_DAILY_OBJECTIVE",
    mappingQuality: mapped?.confidence ?? "UNMEASURED",
    missing: [] as string[],
  };
}

export function analyzeLeveragedDivergence(input: {
  symbol?: unknown;
  underlyingSymbol?: unknown;
  leverageFactor?: unknown;
  etfBars?: unknown;
  underlyingBars?: unknown;
  indexBars?: unknown;
  window?: unknown;
  zThreshold?: unknown;
  dropThresholdPct?: unknown;
  drawdownLookback?: unknown;
}): DivergenceResult {
  const pair = resolveLeveragedPair(input.symbol, input.leverageFactor, input.underlyingSymbol);
  const window = positiveInt(input.window, 20);
  const zThreshold = positive(input.zThreshold, 2);
  const dropThresholdPct = positive(input.dropThresholdPct, 3);
  const drawdownLookback = positiveInt(input.drawdownLookback, 20);
  const etf = barMap(input.etfBars);
  const underlying = barMap(input.underlyingBars);
  const index = barMap(input.indexBars);
  const baseMissing = [...pair.missing];
  if (!etf.bars.length) baseMissing.push("ETF_BARS");
  if (!underlying.bars.length) baseMissing.push("UNDERLYING_BARS");
  const header = {
    engine: "TIS_LEVERAGED_DIVERGENCE" as const,
    symbol: pair.symbol,
    underlyingSymbol: pair.underlyingSymbol,
    leverageFactor: pair.leverageFactor,
    leverageQuality: pair.leverageQuality,
    leverageSource: pair.leverageSource,
    mappingQuality: pair.mappingQuality,
    window,
    zThreshold,
    dropThresholdPct,
    feedsAutoTrading: false as const,
  };
  if (etf.error || underlying.error || index.error) {
    return {
      ...header,
      quality: "UNMEASURED",
      missing: [...baseMissing, etf.error, underlying.error, index.error].filter((item): item is string => Boolean(item)),
      days: [],
      latest: null,
      abnormalCount: null,
      dropFlagCount: null,
    };
  }
  etf.bars.sort((left, right) => left.date.localeCompare(right.date));
  const underlyingByDay = new Map(underlying.bars.map((bar) => [dayKey(bar.date), bar]));
  const indexOrdered = [...index.bars].sort((left, right) => left.date.localeCompare(right.date));
  const gaps: Array<number | null> = [];
  const days: DivergenceDay[] = [];
  for (let indexOfBar = 1; indexOfBar < etf.bars.length; indexOfBar += 1) {
    const current = etf.bars[indexOfBar];
    const previous = etf.bars[indexOfBar - 1];
    if (!current || !previous) continue;
    const date = dayKey(current.date);
    const previousDate = dayKey(previous.date);
    const missing: string[] = [];
    const underlyingNow = underlyingByDay.get(date);
    const underlyingPrev = underlyingByDay.get(previousDate);
    const etfReturn = returnPct(previous.close, current.close);
    const underlyingReturn =
      underlyingNow && underlyingPrev ? returnPct(underlyingPrev.close, underlyingNow.close) : null;
    if (!underlyingNow || !underlyingPrev) missing.push("UNDERLYING_BAR");
    if (etfReturn === null) missing.push("ETF_RETURN");
    if (underlyingReturn === null && underlyingNow && underlyingPrev) missing.push("UNDERLYING_RETURN");
    const leverage = pair.leverageFactor;
    if (leverage === null) missing.push("LEVERAGE_UNMEASURED");
    const gap =
      etfReturn === null || underlyingReturn === null || leverage === null ? null : etfReturn - leverage * underlyingReturn;
    if (gap === null && !missing.includes("LEVERAGE_UNMEASURED")) missing.push("GAP_UNMEASURED");
    gaps.push(gap);
    const zScore = rollingZ(gaps, window);
    if (gap !== null && zScore === null) missing.push("ZSCORE_UNMEASURED");
    const indexDrawdown = indexDrawdownPct(indexOrdered, date, drawdownLookback);
    const sharpUnderlyingDrop = underlyingReturn === null ? null : underlyingReturn <= -dropThresholdPct;
    const sharpIndexDrawdown = indexDrawdown === null ? null : indexDrawdown >= dropThresholdPct;
    const abnormal = zScore === null ? null : Math.abs(zScore) >= zThreshold;
    const duringDrop = sharpUnderlyingDrop === true || sharpIndexDrawdown === true;
    const flag: DivergenceFlag =
      gap === null || abnormal === null ? "UNMEASURED" : abnormal && duringDrop ? "ABNORMAL_GAP_DURING_DROP" : abnormal ? "ABNORMAL_GAP" : "NONE";
    days.push({
      date,
      etfReturnPct: etfReturn === null ? null : round(etfReturn, 4),
      underlyingReturnPct: underlyingReturn === null ? null : round(underlyingReturn, 4),
      indexDrawdownPct: indexDrawdown === null ? null : round(indexDrawdown, 4),
      gapPct: gap === null ? null : round(gap, 4),
      zScore: zScore === null ? null : round(zScore, 4),
      abnormal,
      sharpUnderlyingDrop,
      sharpIndexDrawdown,
      flag,
      missing,
    });
  }
  const measuredDays = days.filter((day) => day.gapPct !== null);
  const flagged = days.filter((day) => day.flag === "ABNORMAL_GAP" || day.flag === "ABNORMAL_GAP_DURING_DROP");
  const quality: Quality = !days.length || pair.leverageFactor === null
    ? "UNMEASURED"
    : measuredDays.length === days.length && pair.leverageQuality === "MEASURED"
      ? "MEASURED"
      : measuredDays.length
        ? "PARTIAL"
        : "UNMEASURED";
  return {
    ...header,
    quality,
    missing: unique(baseMissing),
    days,
    latest: days.at(-1) ?? null,
    abnormalCount: pair.leverageFactor === null ? null : flagged.length,
    dropFlagCount: pair.leverageFactor === null ? null : days.filter((day) => day.flag === "ABNORMAL_GAP_DURING_DROP").length,
  };
}

export function divergenceSummary(result: DivergenceResult) {
  return {
    symbol: result.symbol,
    underlyingSymbol: result.underlyingSymbol,
    leverageFactor: result.leverageFactor,
    leverageQuality: result.leverageQuality,
    quality: result.quality,
    latest: result.latest
      ? {
          date: result.latest.date,
          gapPct: result.latest.gapPct,
          zScore: result.latest.zScore,
          flag: result.latest.flag,
        }
      : null,
    abnormalCount: result.abnormalCount,
    dropFlagCount: result.dropFlagCount,
    feedsAutoTrading: false as const,
  };
}

function returnPct(previous: number, current: number): number | null {
  if (!(previous > 0) || !Number.isFinite(current)) return null;
  return (current / previous - 1) * 100;
}

function rollingZ(gaps: readonly (number | null)[], window: number): number | null {
  if (gaps.length <= window) return null;
  const sample = gaps.slice(gaps.length - window - 1, gaps.length - 1);
  if (sample.length !== window || sample.some((value) => value === null)) return null;
  const values = sample as number[];
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  if (!Number.isFinite(variance) || variance === 0) return null;
  const current = gaps[gaps.length - 1];
  if (current === null) return null;
  return (current - mean) / Math.sqrt(variance);
}

function indexDrawdownPct(bars: readonly Bar[], date: string, lookback: number): number | null {
  const end = bars.findIndex((bar) => dayKey(bar.date) === date);
  if (end < 0) return null;
  const start = Math.max(0, end - lookback + 1);
  const slice = bars.slice(start, end + 1);
  if (slice.length < 2) return null;
  const peak = Math.max(...slice.map((bar) => bar.close));
  const last = slice.at(-1);
  if (!last || !(peak > 0)) return null;
  return ((peak - last.close) / peak) * 100;
}

function barMap(input: unknown): { bars: Bar[]; error: string | null } {
  if (input === undefined || input === null) return { bars: [], error: null };
  if (!Array.isArray(input)) return { bars: [], error: "BARS_NOT_ARRAY" };
  const bars: Bar[] = [];
  for (const raw of input) {
    const row = raw as Record<string, unknown>;
    const date = typeof row.date === "string" ? row.date : "";
    const close = finiteNumber(row.close);
    const high = finiteNumber(row.high ?? row.close);
    const low = finiteNumber(row.low ?? row.close);
    const volume = finiteNumber(row.volume ?? 0);
    const open = finiteNumber(row.open ?? row.close);
    if (!date || close === null || close <= 0 || high === null || low === null || volume === null || volume < 0) {
      return { bars: [], error: "BAD_BAR" };
    }
    bars.push({ date, open, high, low, close, volume });
  }
  return { bars, error: null };
}

function positive(value: unknown, fallback: number): number {
  const parsed = finiteNumber(value);
  return parsed !== null && parsed > 0 ? parsed : fallback;
}

function positiveInt(value: unknown, fallback: number): number {
  const parsed = positive(value, fallback);
  return Number.isInteger(parsed) ? parsed : fallback;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
