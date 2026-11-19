import type { Bar } from "../analysis/bars.js";
import { round } from "../number.js";

export type Observation = { date: string; value: number };

export function parseFredCsv(text: string): Observation[] {
  const lines = text.trim().split(/\r?\n/).slice(1);
  const observations: Observation[] = [];
  for (const line of lines) {
    const [date, raw] = line.split(",");
    if (!date || !raw) continue;
    const token = raw.trim();
    if (!token || token === ".") continue;
    const value = Number(token);
    if (!Number.isFinite(value)) continue;
    observations.push({ date: date.trim(), value });
  }
  return observations;
}

export function parseFredObservations(payload: unknown): Observation[] {
  const rows = payload && typeof payload === "object" ? (payload as { observations?: unknown }).observations : null;
  if (!Array.isArray(rows)) return [];
  const observations: Observation[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const date = String((row as { date?: unknown }).date ?? "");
    const raw = String((row as { value?: unknown }).value ?? "");
    if (!date || raw === "." || raw === "") continue;
    const value = Number(raw);
    if (Number.isFinite(value)) observations.push({ date, value });
  }
  observations.sort((left, right) => left.date.localeCompare(right.date));
  return observations;
}

export function latestPair(observations: readonly Observation[]): { value: number; previous: number | null; date: string; change: number | null } | null {
  if (!observations.length) return null;
  const current = observations[observations.length - 1];
  const previous = observations.length > 1 ? observations[observations.length - 2] : null;
  if (!current) return null;
  const change = previous ? round(current.value - previous.value, 4) : null;
  return { value: current.value, previous: previous?.value ?? null, date: current.date, change };
}

export function valueOnOrBefore(observations: readonly Observation[], date: string): number | null {
  let found: number | null = null;
  for (const observation of observations) {
    if (observation.date <= date) found = observation.value;
    else break;
  }
  return found;
}

export function shiftDate(isoDate: string, days: number): string {
  const parsed = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return isoDate;
  return new Date(parsed + days * 86_400_000).toISOString().slice(0, 10);
}

/** RRP is published in billions; WALCL and TGA are millions. */
export function netLiquidityMillions(walcl: number, tga: number, rrpBillions: number): number {
  return walcl - tga - rrpBillions * 1000;
}

export type DrawdownStats = {
  last: number | null;
  previous: number | null;
  changePct: number | null;
  change20dPct: number | null;
  drawdown52wPct: number | null;
  drawdownHistoryPct: number | null;
  asOf: string | null;
  historyBars: number;
};

export function drawdownFromBars(bars: readonly Bar[]): DrawdownStats {
  const empty: DrawdownStats = {
    last: null,
    previous: null,
    changePct: null,
    change20dPct: null,
    drawdown52wPct: null,
    drawdownHistoryPct: null,
    asOf: null,
    historyBars: bars.length,
  };
  const last = bars.at(-1);
  if (!last || !(last.close > 0)) return empty;
  const previous = bars.at(-2);
  const week = bars.slice(-252);
  const peak52 = week.length >= 252 ? Math.max(...week.map((bar) => bar.high)) : null;
  const peakHistory = Math.max(...bars.map((bar) => bar.high));
  const base20 = bars.length > 20 ? bars[bars.length - 21] : null;
  return {
    last: last.close,
    previous: previous?.close ?? null,
    changePct: previous && previous.close > 0 ? round((last.close / previous.close - 1) * 100, 4) : null,
    change20dPct: base20 && base20.close > 0 ? round((last.close / base20.close - 1) * 100, 4) : null,
    drawdown52wPct: peak52 && peak52 > 0 ? round((last.close / peak52 - 1) * 100, 4) : null,
    drawdownHistoryPct: peakHistory > 0 ? round((last.close / peakHistory - 1) * 100, 4) : null,
    asOf: last.date.slice(0, 10),
    historyBars: bars.length,
  };
}
