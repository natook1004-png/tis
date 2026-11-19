import type { Bar } from "../analysis/bars.js";
import { round } from "../number.js";

export const HORIZONS = [5, 20, 60] as const;
export type Horizon = (typeof HORIZONS)[number];

export type Outcome = {
  horizon: Horizon;
  status: "pending" | "measured";
  returnPct: number | null;
  maePct: number | null;
  hit: boolean | null;
  exitPrice: number | null;
  exitDate: string | null;
};

/**
 * Hit means the close at the horizon is above the entry price.
 * MAE is the worst low in the horizon window versus the entry, in percent.
 * A horizon is pending until that many later trading bars exist.
 */
export function evaluateHorizons(entryPrice: number | null, signalDate: string, bars: readonly Bar[]): Outcome[] {
  const future = bars
    .filter((bar) => bar.date.slice(0, 10) > signalDate && bar.close > 0)
    .sort((left, right) => left.date.localeCompare(right.date));
  return HORIZONS.map((horizon) => {
    if (entryPrice === null || !(entryPrice > 0) || future.length < horizon) {
      return { horizon, status: "pending", returnPct: null, maePct: null, hit: null, exitPrice: null, exitDate: null };
    }
    const window = future.slice(0, horizon);
    const exit = window[horizon - 1];
    if (!exit) return { horizon, status: "pending", returnPct: null, maePct: null, hit: null, exitPrice: null, exitDate: null };
    const returnPct = round((exit.close / entryPrice - 1) * 100, 4);
    const worst = Math.min(...window.map((bar) => bar.low));
    const maePct = round((worst / entryPrice - 1) * 100, 4);
    return {
      horizon,
      status: "measured",
      returnPct,
      maePct,
      hit: returnPct > 0,
      exitPrice: exit.close,
      exitDate: exit.date.slice(0, 10),
    };
  });
}

export function horizonStats(outcomes: readonly Outcome[]): { count: number; hits: number; hitRate: number | null; avgReturn: number | null; avgMae: number | null } {
  const measured = outcomes.filter((outcome) => outcome.status === "measured" && outcome.returnPct !== null && outcome.hit !== null);
  if (!measured.length) return { count: 0, hits: 0, hitRate: null, avgReturn: null, avgMae: null };
  const hits = measured.filter((outcome) => outcome.hit).length;
  const avgReturn = round(measured.reduce((sum, outcome) => sum + (outcome.returnPct ?? 0), 0) / measured.length, 4);
  const maeValues = measured.filter((outcome) => outcome.maePct !== null);
  const avgMae = maeValues.length ? round(maeValues.reduce((sum, outcome) => sum + (outcome.maePct ?? 0), 0) / maeValues.length, 4) : null;
  return { count: measured.length, hits, hitRate: round(hits / measured.length, 4), avgReturn, avgMae };
}
