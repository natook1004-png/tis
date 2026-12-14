import { indicatorsFromBars } from "./surge.js";
import type { Bar } from "./bars.js";

export type Indicators = ReturnType<typeof indicatorsFromBars>;
export type IndicatorKey = keyof Indicators;

/**
 * Pick only the requested indicators from a full indicator set.
 * An empty selection, or one with no known keys, returns the full set so
 * existing callers keep their current behaviour.
 */
export function selectIndicators(all: Indicators, selected: readonly string[]): Partial<Indicators> {
  const keys = [...new Set(selected)].filter((key): key is IndicatorKey => key in all);
  if (keys.length === 0) return all;
  return Object.fromEntries(keys.map((key) => [key, all[key]])) as Partial<Indicators>;
}

export function computeSelectedIndicators(bars: readonly Bar[], selected: readonly string[]): Partial<Indicators> {
  return selectIndicators(indicatorsFromBars(bars), selected);
}
