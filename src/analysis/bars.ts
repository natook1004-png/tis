import { finiteNumber } from "../number.js";

export type Bar = {
  date: string;
  open: number | null;
  high: number;
  low: number;
  close: number;
  volume: number;
};

const isoDate = (value: unknown): string | null => {
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
};

export function normalizeBars(input: unknown): { bars: Bar[]; error: string | null } {
  if (!Array.isArray(input)) return { bars: [], error: "BARS_NOT_ARRAY" };
  const bars: Bar[] = [];
  for (const raw of input) {
    const row = raw as Record<string, unknown>;
    const date = isoDate(row.date ?? row.timestamp ?? row.t);
    const close = finiteNumber(row.close ?? row.c);
    const high = finiteNumber(row.high ?? row.h);
    const low = finiteNumber(row.low ?? row.l);
    const volume = finiteNumber(row.volume ?? row.v);
    const open = finiteNumber(row.open ?? row.o);
    if (
      !date ||
      close === null ||
      high === null ||
      low === null ||
      close <= 0 ||
      low > high ||
      volume === null ||
      volume < 0 ||
      (open !== null && open <= 0)
    ) {
      return { bars: [], error: "BAD_BAR" };
    }
    bars.push({ date, open, high, low, close, volume });
  }
  for (let index = 1; index < bars.length; index += 1) {
    const previous = bars[index - 1];
    const current = bars[index];
    if (!previous || !current || current.date <= previous.date) {
      return { bars: [], error: "BARS_NOT_STRICTLY_ASCENDING" };
    }
  }
  return { bars, error: null };
}

export function closes(bars: readonly Bar[]): number[] {
  return bars.map((bar) => bar.close);
}

export function sampleBreakoutBars(count = 80): Bar[] {
  const start = Date.UTC(2026, 0, 2);
  const bars: Bar[] = [];
  let close = 100;
  for (let index = 0; index < count; index += 1) {
    const open = Math.round(close * 10000) / 10000;
    close = open + (index < count - 1 ? 0.45 : 6);
    bars.push({
      date: new Date(start + index * 86_400_000).toISOString(),
      open,
      high: Math.round((Math.max(open, close) + 0.35) * 10000) / 10000,
      low: Math.round((Math.min(open, close) - 0.15) * 10000) / 10000,
      close: Math.round(close * 10000) / 10000,
      volume: index === count - 1 ? 2_400_000 : 1_000_000,
    });
  }
  return bars;
}
