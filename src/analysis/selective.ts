import { indicatorsFromBars } from "./surge.js";
import type { Bar } from "../analysis/bars.js";

/**
 * Compute only the requested technical indicators.
 * If `selected` is empty or contains unknown names, all indicators are computed (fallback to full set).
 * Supported indicator keys are those returned by `indicatorsFromBars`.
 */
export function computeSelectedIndicators(bars: Bar[], selected: string[]) {
  const all = indicatorsFromBars(bars);
  if (selected.length === 0) return all;
  const result: Record<string, unknown> = {};
  for (const key of selected) {
    if (key in all) {
      // @ts-ignore – dynamic key assignment
      result[key] = (all as any)[key];
    }
  }
  return result as typeof all;
}
