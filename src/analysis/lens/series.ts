// AI 렌즈용 지표 계산 — TradingView Pine 내장 함수와 같은 방식으로 계산한다 (2026-12-06, owner: claude).
// 원본 계산식: roan-maverick/tradingview-indicator-for-ai-agents (MIT) docs/SPECIFICATION.md §3.
// 모든 함수는 입력과 같은 길이의 배열을 돌려주고, 아직 계산할 수 없는 칸은 null 이다(0으로 채우지 않는다).

export type Num = number | null;

/** Pine ta.sma */
export function sma(src: readonly Num[], len: number): Num[] {
  const out: Num[] = new Array(src.length).fill(null);
  for (let i = len - 1; i < src.length; i++) {
    let sum = 0;
    let ok = true;
    for (let j = i - len + 1; j <= i; j++) {
      const v = src[j];
      if (v === null || v === undefined) { ok = false; break; }
      sum += v;
    }
    if (ok) out[i] = sum / len;
  }
  return out;
}

/** 재귀 평균(EMA·RMA 공통). 첫 값은 앞 len개 단순평균으로 시작한다(Pine 문서의 pine_ema·pine_rma와 같음). */
function recursive(src: readonly Num[], len: number, alpha: number): Num[] {
  const out: Num[] = new Array(src.length).fill(null);
  let prev: number | null = null;
  let run = 0;
  let sum = 0;
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (v === null || v === undefined) {
      if (prev === null) { run = 0; sum = 0; }
      else out[i] = prev; // 중간 결측은 직전 값 유지
      continue;
    }
    if (prev === null) {
      run += 1;
      sum += v;
      if (run === len) { prev = sum / len; out[i] = prev; }
      continue;
    }
    prev = alpha * v + (1 - alpha) * prev;
    out[i] = prev;
  }
  return out;
}

/** Pine ta.ema */
export const ema = (src: readonly Num[], len: number): Num[] => recursive(src, len, 2 / (len + 1));
/** Pine ta.rma (Wilder) */
export const rma = (src: readonly Num[], len: number): Num[] => recursive(src, len, 1 / len);

/** Pine ta.rsi */
export function rsi(close: readonly number[], len: number): Num[] {
  const up: Num[] = [null];
  const down: Num[] = [null];
  for (let i = 1; i < close.length; i++) {
    const ch = close[i]! - close[i - 1]!;
    up.push(Math.max(ch, 0));
    down.push(Math.max(-ch, 0));
  }
  const u = rma(up, len);
  const d = rma(down, len);
  return close.map((_, i) => {
    const a = u[i];
    const b = d[i];
    if (a === null || a === undefined || b === null || b === undefined) return null;
    if (b === 0) return 100;
    if (a === 0) return 0;
    return 100 - 100 / (1 + a / b);
  });
}

/** Pine ta.tr(true): 첫 봉은 고가-저가 */
export function trueRange(high: readonly number[], low: readonly number[], close: readonly number[]): number[] {
  return high.map((h, i) => {
    const l = low[i]!;
    if (i === 0) return h - l;
    const pc = close[i - 1]!;
    return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  });
}

/** Pine ta.atr */
export const atr = (high: readonly number[], low: readonly number[], close: readonly number[], len: number): Num[] =>
  rma(trueRange(high, low, close), len);

/** Pine ta.macd → 히스토그램 */
export function macdHist(close: readonly number[], fast = 12, slow = 26, signal = 9): Num[] {
  const f = ema(close, fast);
  const s = ema(close, slow);
  const line: Num[] = close.map((_, i) => (f[i] === null || s[i] === null ? null : f[i]! - s[i]!));
  const sig = ema(line, signal);
  return line.map((v, i) => (v === null || sig[i] === null ? null : v - sig[i]!));
}

/** Pine ta.dmi(len, len) → [DI+, DI-, ADX] */
export function dmi(high: readonly number[], low: readonly number[], close: readonly number[], len: number, adxLen = len): { plus: Num[]; minus: Num[]; adx: Num[] } {
  const plusDM: Num[] = [null];
  const minusDM: Num[] = [null];
  for (let i = 1; i < high.length; i++) {
    const up = high[i]! - high[i - 1]!;
    const down = low[i - 1]! - low[i]!;
    plusDM.push(up > down && up > 0 ? up : 0);
    minusDM.push(down > up && down > 0 ? down : 0);
  }
  const trur = rma(trueRange(high, low, close), len);
  const p = rma(plusDM, len);
  const m = rma(minusDM, len);
  const plus: Num[] = [];
  const minus: Num[] = [];
  let lastP: Num = null;
  let lastM: Num = null;
  for (let i = 0; i < high.length; i++) {
    const t = trur[i];
    // Pine fixnan: 계산 불가 칸은 직전 유효 값
    if (t !== null && t !== undefined && t !== 0 && p[i] !== null && m[i] !== null) {
      lastP = (100 * p[i]!) / t;
      lastM = (100 * m[i]!) / t;
    }
    plus.push(lastP);
    minus.push(lastM);
  }
  const dx: Num[] = plus.map((a, i) => {
    const b = minus[i];
    if (a === null || b === null || b === undefined) return null;
    const sum = a + b;
    return Math.abs(a - b) / (sum === 0 ? 1 : sum);
  });
  const adxRaw = rma(dx, adxLen);
  return { plus, minus, adx: adxRaw.map((v) => (v === null ? null : 100 * v)) };
}

/** Pine ta.percentrank: 앞선 len개 값 중 지금 값 이하인 비율(%) */
export function percentRank(src: readonly Num[], len: number): Num[] {
  return src.map((v, i) => {
    if (v === null || i < len) return null;
    let count = 0;
    for (let k = 1; k <= len; k++) {
      const p = src[i - k];
      if (p === null || p === undefined) return null;
      if (p <= v) count += 1;
    }
    return (count / len) * 100;
  });
}

/** Pine ta.pivothigh / pivotlow: 확인된 칸(오른쪽 n봉 뒤)에 값을 둔다 */
export function pivots(src: readonly number[], n: number, kind: "high" | "low"): Num[] {
  const out: Num[] = new Array(src.length).fill(null);
  for (let i = 2 * n; i < src.length; i++) {
    const c = i - n;
    const v = src[c]!;
    let ok = true;
    for (let k = c - n; k <= c + n; k++) {
      if (k === c) continue;
      const w = src[k]!;
      if (kind === "high" ? w >= v : w <= v) { ok = false; break; }
    }
    if (ok) out[i] = v;
  }
  return out;
}
