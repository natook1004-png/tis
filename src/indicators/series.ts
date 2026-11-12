import { EMA, RSI, SMA } from "trading-signals";

export function simpleMovingAverage(values: readonly number[], period: number, offset = 0): number | null {
  if (period <= 0 || offset < 0) return null;
  const end = values.length - offset;
  if (end < period) return null;
  const indicator = new SMA(period);
  let result: number | null = null;
  for (let index = end - period; index < end; index += 1) {
    const next = indicator.add(values[index] ?? Number.NaN);
    if (typeof next === "number" && Number.isFinite(next)) result = next;
  }
  return result;
}

export function exponentialMovingAverage(values: readonly number[], period: number, offset = 0): number | null {
  if (period <= 0 || offset < 0) return null;
  const end = values.length - offset;
  if (end < period) return null;
  const indicator = new EMA(period);
  let result: number | null = null;
  for (let index = 0; index < end; index += 1) {
    const next = indicator.add(values[index] ?? Number.NaN);
    if (typeof next === "number" && Number.isFinite(next)) result = next;
  }
  return result;
}

export function relativeStrengthIndex(values: readonly number[], period: number, offset = 0): number | null {
  if (period <= 0 || offset < 0) return null;
  const end = values.length - offset;
  const indicator = new RSI(period);
  let result: number | null = null;
  for (let index = 0; index < end; index += 1) {
    const next = indicator.add(values[index] ?? Number.NaN);
    if (typeof next === "number" && Number.isFinite(next)) result = next;
  }
  return result;
}

export function prefixSums(values: readonly number[]): number[] {
  const sums = [0];
  for (const value of values) sums.push((sums[sums.length - 1] ?? 0) + value);
  return sums;
}

export function averageFromPrefix(prefix: readonly number[], period: number, endExclusive: number): number | null {
  if (period <= 0 || endExclusive < period || endExclusive >= prefix.length) return null;
  return ((prefix[endExclusive] ?? 0) - (prefix[endExclusive - period] ?? 0)) / period;
}
