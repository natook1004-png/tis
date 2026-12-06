// AI 판단용 패킷 — 원본 PACKET_SCHEMA(ai-agent-lens/v1)에 맞춰 한 확정봉의 정보를 묶는다 (2026-12-06, owner: claude).
// 원본: roan-maverick/tradingview-indicator-for-ai-agents (MIT) docs/PACKET_SCHEMA.md, SPECIFICATION.md §8.
import type { Bar } from "../bars.js";
import { LENS_SCHEMA, type LensBar } from "./engine.js";

const r = (v: number | null | undefined, d = 2): number | null => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

/** 캔들 모양(원본 §8 순서 그대로, 첫 일치) */
export function candlePattern(b: Bar, prev: Bar | null, atr: number | null): string {
  const o = b.open ?? b.close, h = b.high, l = b.low, c = b.close;
  const rng = h - l;
  if (rng <= 0) return "FLAT";
  const body = Math.abs(c - o), up = h - Math.max(o, c), dn = Math.min(o, c) - l;
  if (prev) {
    const po = prev.open ?? prev.close, pc = prev.close;
    if (c > o && pc < po && c >= po && o <= pc) return "BULLISH_ENGULFING";
    if (c < o && pc > po && o >= pc && c <= po) return "BEARISH_ENGULFING";
  }
  if (body / rng <= 0.1) return "DOJI";
  if (dn >= 2 * body && up <= 0.15 * rng) return "HAMMER";
  if (up >= 2 * body && dn <= 0.15 * rng) return "SHOOTING_STAR";
  if (body / rng >= 0.9) return c > o ? "BULLISH_MARUBOZU" : "BEARISH_MARUBOZU";
  if (prev && h < prev.high && l > prev.low) return "INSIDE_BAR";
  if (prev && h > prev.high && l < prev.low) return "OUTSIDE_BAR";
  if (atr && atr > 0 && rng >= 1.8 * atr) return c > o ? "WIDE_RANGE_BULL" : "WIDE_RANGE_BEAR";
  return "NONE";
}

export function candleAnatomy(b: Bar, prev: Bar | null, atr: number | null) {
  const o = b.open ?? b.close, rng = b.high - b.low;
  return {
    open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume,
    direction: b.close > o ? "bull" : b.close < o ? "bear" : "flat",
    body_pct: r(rng > 0 ? (Math.abs(b.close - o) / rng) * 100 : 0, 1),
    upper_wick_pct: r(rng > 0 ? ((b.high - Math.max(o, b.close)) / rng) * 100 : 0, 1),
    lower_wick_pct: r(rng > 0 ? ((Math.min(o, b.close) - b.low) / rng) * 100 : 0, 1),
    range_atr: r(atr && atr > 0 ? rng / atr : null),
    close_position_pct: r(rng > 0 ? ((b.close - b.low) / rng) * 100 : 50, 1),
    closed_above_prev_high: prev ? b.close > prev.high : null,
    closed_below_prev_low: prev ? b.close < prev.low : null,
    pattern: candlePattern(b, prev, atr),
  };
}

/** 전날(UTC) 고가·저가 — 지금 봉보다 앞선 날만 */
function prevDayLevels(bars: readonly Bar[], i: number): { high: number | null; low: number | null } {
  const today = bars[i]!.date.slice(0, 10);
  let day: string | null = null;
  let hi = -Infinity, lo = Infinity;
  for (let k = i - 1; k >= 0; k--) {
    const d = bars[k]!.date.slice(0, 10);
    if (d === today) continue;
    if (day === null) day = d;
    if (d !== day) break;
    hi = Math.max(hi, bars[k]!.high);
    lo = Math.min(lo, bars[k]!.low);
  }
  return day === null ? { high: null, low: null } : { high: hi, low: lo };
}

/** AI에게 넘길 한 봉 패킷(숫자만, 지시문 없음) */
export function buildAgentPacket(symbol: string, timeframe: string, bars: readonly Bar[], lens: readonly LensBar[], i: number, recent = 5) {
  const lb = lens[i]!;
  const bar = bars[i]!;
  const prev = i > 0 ? bars[i - 1]! : null;
  const pd = prevDayLevels(bars, i);
  const recentCandles = [];
  for (let k = Math.max(0, i - recent + 1); k <= i; k++) {
    const a = candleAnatomy(bars[k]!, k > 0 ? bars[k - 1]! : null, lens[k]!.atr);
    recentCandles.push({ time: bars[k]!.date, o: a.open, h: a.high, l: a.low, c: a.close, dir: a.direction, body_pct: a.body_pct, range_atr: a.range_atr, pattern: a.pattern });
  }
  return {
    schema: LENS_SCHEMA,
    event: lb.event,
    symbol,
    timeframe,
    time: bar.date,
    candle: candleAnatomy(bar, prev, lb.atr),
    recent_candles: recentCandles,
    regime: lb.regime,
    trend: { htf_bias: lb.htfBias },
    momentum: { rsi: lb.rsi },
    strength: { adx: lb.adx },
    volatility: { atr: r(lb.atr, 4), atr_percentile: lb.atrPct },
    volume: { relative: lb.relVol },
    structure: { bias: lb.structure.bias, event: lb.structure.event, last_swing_high: lb.structure.lastSwingHigh, last_swing_low: lb.structure.lastSwingLow },
    levels: { prev_day_high: pd.high, prev_day_low: pd.low },
    scores: { long: lb.longScore, short: lb.shortScore, threshold: 70, long_factors: lb.longFactors, short_factors: lb.shortFactors },
    trade: { side: lb.trade.side, status: lb.trade.status, entry: lb.trade.entry, stop: lb.trade.stop, target_1: lb.trade.target1, target_2: lb.trade.target2 },
  };
}
