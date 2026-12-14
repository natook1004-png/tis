import { type Bar } from "./bars.js";
import { indicatorsFromBars, scoreSurge, screenConditions } from "./surge.js";

export type IndicatorOption = "returns" | "volumeRatio" | "rsi" | "maGap" | "surge" | "screen";

export interface SelectiveIndicatorsInput {
  bars: Bar[];
  indicators?: IndicatorOption[];
  issueScore?: number | null;
}

export function calculateSelectiveIndicators(input: SelectiveIndicatorsInput) {
  const { bars, indicators, issueScore = null } = input;
  const requested = new Set(
    indicators && indicators.length > 0
      ? indicators
      : (["returns", "volumeRatio", "rsi", "maGap", "surge", "screen"] as IndicatorOption[])
  );

  const baseNeeded =
    requested.has("returns") ||
    requested.has("volumeRatio") ||
    requested.has("rsi") ||
    requested.has("maGap") ||
    requested.has("surge") ||
    requested.has("screen");

  const base = baseNeeded && bars.length > 0 ? indicatorsFromBars(bars) : null;
  const result: Record<string, unknown> = {};

  if (base) {
    if (requested.has("returns")) {
      result.returns = { ret1: base.ret1, ret5: base.ret5, ret20: base.ret20 };
    }
    if (requested.has("volumeRatio")) {
      result.volumeRatio = base.volumeRatio;
    }
    if (requested.has("rsi")) {
      result.rsi14 = base.rsi14;
    }
    if (requested.has("maGap")) {
      result.ma20GapPct = base.ma20GapPct;
    }
    if (requested.has("surge")) {
      result.surge = scoreSurge({
        ret1: base.ret1,
        ret5: base.ret5,
        ret20: base.ret20,
        volumeRatio: base.volumeRatio,
        rsi14: base.rsi14,
        ma20GapPct: base.ma20GapPct,
        issueScore,
      });
    }
    if (requested.has("screen")) {
      result.screen = screenConditions(base);
    }
  }

  return {
    calculated: Object.keys(result),
    indicators: result,
  };
}
