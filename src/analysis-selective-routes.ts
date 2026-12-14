import { normalizeBars } from "./analysis/bars.js";
import { calculateSelectiveIndicators, type IndicatorOption } from "./analysis/selective-indicators.js";

export async function selectiveIndicatorsRoute(body: Record<string, unknown>) {
  const barsInput = Array.isArray(body.bars) ? body.bars : [];
  const normalized = normalizeBars(barsInput);
  const requestedIndicators = Array.isArray(body.indicators)
    ? (body.indicators.filter((item): item is IndicatorOption => typeof item === "string") as IndicatorOption[])
    : undefined;

  const issueScore = typeof body.issueScore === "number" ? body.issueScore : null;
  const result = calculateSelectiveIndicators({
    bars: normalized.bars,
    indicators: requestedIndicators,
    issueScore,
  });

  return {
    symbol: typeof body.symbol === "string" ? body.symbol.toUpperCase() : null,
    quality: normalized.quality,
    missing: normalized.error ? [normalized.error] : [],
    ...result,
    orderPlaced: false as const,
  };
}
