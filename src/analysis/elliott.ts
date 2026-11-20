// 엘리엇 파동 "후보" 찾기 — 실제 일봉에서 고점·저점(지그재그)을 자동으로 찾고,
// 기본 규칙(2파·3파·4파)을 통과한 카운트만 후보로 낸다.
// 결과는 매수·매도 신호가 아니라 참고 자료다. 확신도는 확률이 아니라 후보끼리 비교하는 상대 점수다.
// 규칙 문구·피보나치 기준 일부는 Grok 초안(엘리엇 보드, 2026-11-19)의 규칙 검사를 참고해 다시 썼다.
// Grok 초안의 표본 데이터(미리 정한 파동에 맞춰 만든 가짜 시세)는 쓰지 않는다.
import type { Bar } from "./bars.js";
import { clamp, round, type Quality } from "../number.js";

export type PivotKind = "H" | "L";
export type ZigPivot = { index: number; date: string; price: number; kind: PivotKind; provisional: boolean };
export type RuleStatus = "pass" | "fail" | "guide";
export type ElliottRule = { id: string; name: string; status: RuleStatus; detail: string };
export type WavePoint = { label: string; index: number; date: string; price: number };
export type Degree = "minor" | "intermediate" | "primary";
export type RefLevel = { label: string; price: number; note: string };

export type ElliottCandidate = {
  id: string;
  kind: "impulse" | "zigzag";
  /** 파동 크기. 지그재그 기준(ATR 배수)이 클수록 큰 파동 */
  degree: Degree;
  degreeName: string;
  thresholdPct: number;
  direction: "up" | "down";
  /** 사람이 읽는 현재 위치. 예) "상승 3파 진행 가능성" */
  stage: string;
  /** 지금 진행 중이거나 다음에 올 파동 이름. 예) "3", "A", "C" */
  nextWave: string;
  developing: boolean;
  points: WavePoint[];
  rules: ElliottRule[];
  /** 0~100, 후보끼리 비교하는 상대 점수. 확률이 아니다. */
  confidence: number;
  invalidation: { price: number; note: string };
  levels: RefLevel[];
  summary: string;
};

export type ElliottResult = {
  quality: Quality;
  missing: string[];
  barsUsed: number;
  asOf: string | null;
  last: number | null;
  thresholdPct: number | null;
  /** 주 후보 크기의 고점·저점(후보가 없으면 가장 작은 크기) */
  pivots: ZigPivot[];
  candidates: ElliottCandidate[];
  checked: number;
  rejected: number;
  disclaimer: string;
};

export const ELLIOTT_DISCLAIMER =
  "엘리엇 파동은 보는 사람마다 세는 법이 다릅니다. 여기 숫자는 규칙을 통과한 '후보'와 무효화 가격이며 매수·매도 권유가 아닙니다.";

const MIN_BARS = 60;
const FULL_BARS = 200;

/** 최근 14일 평균 변동폭(ATR %)의 중앙값 × 배수로 지그재그 기준을 정한다(최소 3%, 최대 30%). */
export function zigzagThreshold(bars: readonly Bar[], multiplier = 3): number | null {
  if (bars.length < 20) return null;
  const tr: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const bar = bars[i];
    const prev = bars[i - 1];
    if (!bar || !prev || prev.close <= 0) continue;
    tr.push(Math.max(bar.high - bar.low, Math.abs(bar.high - prev.close), Math.abs(bar.low - prev.close)) / prev.close);
  }
  const atr: number[] = [];
  for (let i = 13; i < tr.length; i += 1) {
    let sum = 0;
    for (let j = i - 13; j <= i; j += 1) sum += tr[j] ?? 0;
    atr.push(sum / 14);
  }
  if (!atr.length) return null;
  const sorted = [...atr].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  return clamp(median * multiplier, 0.03, 0.3);
}

/** 고가·저가 기준 지그재그. 마지막 극점은 아직 확정되지 않았으므로 provisional로 표시한다. */
export function findPivots(bars: readonly Bar[], threshold: number): ZigPivot[] {
  const first = bars[0];
  if (!first || bars.length < 3) return [];
  const pivots: ZigPivot[] = [];
  let trend: 0 | 1 | -1 = 0;
  let hiIdx = 0;
  let loIdx = 0;
  let extIdx = 0;
  const at = (i: number) => bars[i] as Bar;
  const push = (index: number, kind: PivotKind) => {
    const bar = at(index);
    pivots.push({ index, date: bar.date, price: kind === "H" ? bar.high : bar.low, kind, provisional: false });
  };
  for (let i = 1; i < bars.length; i += 1) {
    const bar = at(i);
    if (trend === 0) {
      if (bar.high > at(hiIdx).high) hiIdx = i;
      if (bar.low < at(loIdx).low) loIdx = i;
      if (at(hiIdx).high / at(loIdx).low - 1 >= threshold) {
        if (loIdx < hiIdx) {
          push(loIdx, "L");
          trend = 1;
          extIdx = hiIdx;
        } else {
          push(hiIdx, "H");
          trend = -1;
          extIdx = loIdx;
        }
      }
      continue;
    }
    if (trend === 1) {
      if (bar.high >= at(extIdx).high) extIdx = i;
      else if (1 - bar.low / at(extIdx).high >= threshold) {
        push(extIdx, "H");
        trend = -1;
        extIdx = i;
      }
    } else {
      if (bar.low <= at(extIdx).low) extIdx = i;
      else if (bar.high / at(extIdx).low - 1 >= threshold) {
        push(extIdx, "L");
        trend = 1;
        extIdx = i;
      }
    }
  }
  if (trend !== 0) {
    const kind: PivotKind = trend === 1 ? "H" : "L";
    const bar = at(extIdx);
    pivots.push({ index: extIdx, date: bar.date, price: kind === "H" ? bar.high : bar.low, kind, provisional: true });
  }
  return pivots;
}

const pct = (ratio: number) => `${round(ratio * 100, 1)}%`;
const mult = (ratio: number) => `${round(ratio, 2)}배`;
const nearest = (value: number, fibs: readonly number[]) =>
  fibs.reduce((best, fib) => (Math.abs(value - fib) < Math.abs(value - best) ? fib : best), fibs[0] ?? 0);
/** 피보나치 비율에 가까울수록 1, 멀어질수록 0 (상대 오차 25%에서 0) */
const fibFit = (value: number, fibs: readonly number[]) => {
  const fib = nearest(value, fibs);
  return fib > 0 ? clamp(1 - Math.abs(value - fib) / fib / 0.25, 0, 1) : 0;
};

type Built = Omit<ElliottCandidate, "id" | "points" | "summary" | "degree" | "degreeName" | "thresholdPct"> & { score: number };

function impulse(prices: number[], developing: boolean, bars: number[] = []): Built | null {
  const [p0, p1, p2, p3, p4, p5] = prices;
  if (p0 === undefined || p1 === undefined) return null;
  const up = p1 > p0;
  const s = up ? 1 : -1;
  const w1 = Math.abs(p1 - p0);
  if (w1 <= 0) return null;
  if (p2 === undefined) {
    // 고점·저점이 둘뿐: 새 파동의 첫 다리(1파 또는 A파). 근거가 가장 적어 점수를 낮게 둔다.
    const dir = up ? "상승" : "하락";
    const levels: RefLevel[] = developing
      ? []
      : [0.5, 0.618, 0.786].map((r) => ({ label: `되돌림 ${pct(r)}`, price: p1 - s * w1 * r, note: "첫 다리 되돌림" }));
    return {
      kind: "impulse",
      direction: up ? "up" : "down",
      stage: developing ? `${dir} 1파(또는 A파) 진행 가능성` : `${dir} 1파(또는 A파) 끝 가능성 → 되돌림`,
      nextWave: developing ? "1" : "2",
      developing,
      rules: [{ id: "first", name: "구조 확인", status: "guide", detail: `시작 ${round(p0, 4)} → ${round(p1, 4)} (${pct(w1 / p0)}). 다음 되돌림이 나와야 1파인지 A파인지 가릴 수 있습니다.` }],
      confidence: 0,
      invalidation: { price: p0, note: "이 다리의 시작을 넘으면 이 해석은 무효" },
      levels,
      score: 20,
    };
  }
  const n = prices.length - 1; // 마지막 라벨 번호
  const rules: ElliottRule[] = [];
  let score = 40;
  let hard = false;

  const r2 = Math.abs(p2 - p1) / w1;
  const w2Bad = up ? p2 <= p0 : p2 >= p0;
  rules.push({ id: "w2", name: "2파는 1파 시작을 넘지 않음", status: w2Bad ? "fail" : "pass", detail: `2파 되돌림 ${pct(r2)}${w2Bad ? " — 1파 시작을 넘어 이 카운트는 성립하지 않습니다." : "."}` });
  hard ||= w2Bad;
  if (!(n === 2 && developing)) {
    const fit = fibFit(r2, [0.5, 0.618, 0.786]);
    score += fit * 10;
    rules.push({ id: "w2fib", name: "2파 피보나치(50·61.8·78.6%)", status: fit >= 0.6 ? "pass" : "guide", detail: `${pct(r2)}, 가까운 기준 ${pct(nearest(r2, [0.382, 0.5, 0.618, 0.786]))}.` });
  }

  let w3 = 0;
  if (p3 !== undefined) {
    w3 = Math.abs(p3 - p2);
    const beyond1 = up ? p3 > p1 : p3 < p1;
    const w3Done = !(n === 3 && developing);
    if (w3Done && !beyond1) {
      rules.push({ id: "w3end", name: "3파는 1파 끝을 넘음", status: "fail", detail: "3파가 1파 끝을 넘지 못했습니다." });
      hard = true;
    }
    const m3 = w3 / w1;
    if (m3 >= 1.618) score += 12;
    else if (m3 >= 1) score += 5;
    rules.push({ id: "w3ext", name: "3파 길이(1파의 1.618배 이상이면 연장)", status: m3 >= 1.618 ? "pass" : "guide", detail: `1파의 ${mult(m3)}${n === 3 && developing ? " (진행 중)" : ""}.` });
  }

  if (p4 !== undefined && p3 !== undefined) {
    const overlap = up ? p4 <= p1 : p4 >= p1;
    rules.push({ id: "w4", name: "4파는 1파 영역과 겹치지 않음", status: overlap ? "fail" : "pass", detail: overlap ? "4파가 1파 끝 가격대에 들어왔습니다(대각삼각형이 아니면 성립 안 함)." : `4파가 1파 끝(${round(p1, 4)})과 겹치지 않습니다.` });
    hard ||= overlap;
    const r4 = Math.abs(p4 - p3) / Math.max(w3, 1e-9);
    if (!(n === 4 && developing)) {
      const fit = fibFit(r4, [0.236, 0.382, 0.5]);
      score += fit * 8;
      rules.push({ id: "w4fib", name: "4파 피보나치(23.6·38.2·50%)", status: fit >= 0.6 ? "pass" : "guide", detail: `3파의 ${pct(r4)} 되돌림.` });
      const alternation = Math.abs(r2 - r4) >= 0.15;
      if (alternation) score += 5;
      rules.push({ id: "alt", name: "2·4파 교대(깊이 차이)", status: alternation ? "pass" : "guide", detail: `2파 ${pct(r2)}, 4파 ${pct(r4)}. 참고 기준이며 필수 규칙은 아닙니다.` });
    }
  }

  if (p5 !== undefined && p4 !== undefined) {
    const w5 = Math.abs(p5 - p4);
    const done = !(n === 5 && developing);
    if (done) {
      const shortest = w3 < w1 && w3 < w5;
      rules.push({ id: "w3short", name: "3파는 가장 짧은 파동이 아님", status: shortest ? "fail" : "pass", detail: `1파 1배, 3파 ${mult(w3 / w1)}, 5파 ${mult(w5 / w1)}.` });
      hard ||= shortest;
      const fit = fibFit(w5 / w1, [0.618, 1, 1.618]);
      score += fit * 7;
      rules.push({ id: "w5fib", name: "5파 길이(1파의 0.618·1·1.618배)", status: fit >= 0.6 ? "pass" : "guide", detail: `1파의 ${mult(w5 / w1)}.` });
    } else if (w3 < w1) {
      rules.push({ id: "w3short", name: "3파는 가장 짧은 파동이 아님", status: "guide", detail: `3파가 1파보다 짧습니다. 5파가 3파(${round(w3, 4)})보다 길어지면 이 카운트는 무효입니다.` });
    }
  }
  if (hard) return null;

  // 시간 비율: 조정(2·4파)이 앞 파동 시간의 15%도 안 되면 같은 크기의 파동으로 보기 어렵다.
  const span = (a: number, b: number) => Math.max((bars[b] ?? 0) - (bars[a] ?? 0), 0);
  for (const [fix, base] of [[2, 1], [4, 3]] as const) {
    if (bars.length <= fix || (n === fix && developing)) continue;
    const ratio = span(fix - 1, fix) / Math.max(span(base - 1, base), 1);
    if (ratio < 0.15) {
      score -= 12;
      rules.push({ id: `time${fix}`, name: `${fix}파 시간 비율`, status: "guide", detail: `${fix}파가 ${base}파 시간의 ${pct(ratio)}뿐입니다. 크기가 다른 파동이 섞였을 수 있습니다.` });
    }
  }

  // 구조가 많이 드러날수록(완성된 파동 수) 근거가 늘어난다.
  score += Math.min(n, 5) * 2;
  const next = developing ? String(n) : n >= 5 ? "A" : String(n + 1);
  const dir = up ? "상승" : "하락";
  const stage = developing
    ? `${dir} ${n}파 진행 가능성`
    : n >= 5
      ? `${dir} 5파 완성 가능성 → 조정 A파`
      : `${dir} ${n}파 끝 가능성 → ${n + 1}파`;

  const levels: RefLevel[] = [];
  let inval: { price: number; note: string };
  const wave = developing ? n : n + 1;
  if (wave === 2) {
    for (const r of [0.5, 0.618, 0.786]) levels.push({ label: `2파 ${pct(r)}`, price: p1 - s * w1 * r, note: "1파 되돌림" });
    inval = { price: p0, note: "1파 시작을 넘으면 이 카운트 무효" };
  } else if (wave === 3) {
    for (const m of [1, 1.618, 2.618]) levels.push({ label: `3파 ${m}×1파`, price: p2 + s * w1 * m, note: "2파 끝 + 1파 길이 배수" });
    inval = { price: p2, note: "2파 끝을 다시 깨면 이 카운트 무효" };
  } else if (wave === 4 && p3 !== undefined) {
    for (const r of [0.236, 0.382, 0.5]) levels.push({ label: `4파 ${pct(r)}`, price: p3 - s * w3 * r, note: "3파 되돌림" });
    inval = { price: p1, note: "1파 끝과 겹치면 이 카운트 무효" };
  } else if (wave === 5 && p4 !== undefined) {
    for (const m of [0.618, 1, 1.618]) levels.push({ label: `5파 ${m}×1파`, price: p4 + s * w1 * m, note: "4파 끝 + 1파 길이 배수" });
    inval = { price: p4, note: "4파 끝을 다시 깨면 이 카운트 무효" };
  } else if (p5 !== undefined) {
    const whole = Math.abs(p5 - p0);
    for (const r of [0.382, 0.5, 0.618]) levels.push({ label: `조정 ${pct(r)}`, price: p5 - s * whole * r, note: "1~5파 전체 되돌림" });
    inval = { price: p5, note: "5파 끝을 넘으면 5파 연장 — 조정 카운트 무효" };
  } else return null;

  return { kind: "impulse", direction: up ? "up" : "down", stage, nextWave: next, developing, rules, confidence: 0, invalidation: inval, levels, score };
}

function zigzag(prices: number[], developing: boolean): Built | null {
  const [p0, pa, pb, pc] = prices;
  if (p0 === undefined || pa === undefined || pb === undefined) return null;
  const down = pa < p0; // 하락 지그재그 = 상승 추세의 조정
  const s = down ? -1 : 1;
  const wa = Math.abs(pa - p0);
  if (wa <= 0) return null;
  const rules: ElliottRule[] = [];
  let score = 30;
  const rb = Math.abs(pb - pa) / wa;
  const bBad = rb >= 1;
  rules.push({ id: "b", name: "B파는 A파 시작을 넘지 않음", status: bBad ? "fail" : "pass", detail: `B파 되돌림 ${pct(rb)}.` });
  if (bBad) return null;
  if (!(prices.length === 3 && developing)) {
    const fit = fibFit(rb, [0.5, 0.618, 0.786]);
    score += fit * 8;
    rules.push({ id: "bfib", name: "B파 피보나치(50·61.8·78.6%)", status: fit >= 0.6 ? "pass" : "guide", detail: `${pct(rb)}.` });
  }
  if (pc !== undefined) {
    const beyond = down ? pc < pa : pc > pa;
    const wc = Math.abs(pc - pb);
    if (!developing && !beyond) {
      rules.push({ id: "c", name: "C파는 A파 끝을 넘음", status: "fail", detail: "C파가 A파 끝을 넘지 못했습니다." });
      return null;
    }
    const fit = fibFit(wc / wa, [0.618, 1, 1.618]);
    score += fit * 8;
    rules.push({ id: "cfib", name: "C파 길이(A파의 0.618·1·1.618배)", status: fit >= 0.6 ? "pass" : "guide", detail: `A파의 ${mult(wc / wa)}${developing ? " (진행 중)" : ""}.` });
  }
  const n = prices.length - 1;
  const last = n === 2 ? "B" : "C";
  const dir = down ? "하락" : "상승";
  const stage = developing ? `${dir} 지그재그 ${last}파 진행 가능성` : last === "B" ? `${dir} 지그재그 B파 끝 가능성 → C파` : `${dir} 지그재그(ABC) 완성 가능성`;
  const levels: RefLevel[] = [];
  let inval: { price: number; note: string };
  const wave = developing ? last : last === "B" ? "C" : "끝";
  if (wave === "B") {
    for (const r of [0.5, 0.618, 0.786]) levels.push({ label: `B파 ${pct(r)}`, price: pa - s * wa * r, note: "A파 되돌림" });
    inval = { price: p0, note: "A파 시작을 넘으면 이 카운트 무효" };
  } else if (wave === "C") {
    for (const m of [0.618, 1, 1.618]) levels.push({ label: `C파 ${m}×A파`, price: pb + s * wa * m, note: "B파 끝 + A파 길이 배수" });
    inval = { price: p0, note: "A파 시작을 넘으면 이 카운트 무효" };
  } else {
    inval = { price: pc ?? pb, note: "C파 끝을 넘어 계속 가면 조정이 더 길어진 것" };
  }
  return { kind: "zigzag", direction: down ? "down" : "up", stage, nextWave: developing ? last : last === "B" ? "C" : "-", developing, rules, confidence: 0, invalidation: inval, levels, score };
}

const IMPULSE_LABELS = ["0", "1", "2", "3", "4", "5"];
const ZIGZAG_LABELS = ["0", "A", "B", "C"];

export function analyzeElliott(input: readonly Bar[], options: { multiplier?: number } = {}): ElliottResult {
  const bars = input.filter((bar) => bar.high > 0 && bar.low > 0 && bar.high >= bar.low);
  const lastBar = bars.at(-1);
  const base: ElliottResult = {
    quality: "UNMEASURED",
    missing: [],
    barsUsed: bars.length,
    asOf: lastBar?.date ?? null,
    last: lastBar?.close ?? null,
    thresholdPct: null,
    pivots: [],
    candidates: [],
    checked: 0,
    rejected: 0,
    disclaimer: ELLIOTT_DISCLAIMER,
  };
  if (bars.length < MIN_BARS) return { ...base, missing: ["BARS_TOO_SHORT"] };
  const degrees: { degree: Degree; name: string; multiplier: number }[] = options.multiplier
    ? [{ degree: "minor", name: "작은 파동", multiplier: options.multiplier }]
    : [
        { degree: "minor", name: "작은 파동", multiplier: 3 },
        { degree: "intermediate", name: "중간 파동", multiplier: 5 },
        { degree: "primary", name: "큰 파동", multiplier: 8 },
      ];
  const built: ElliottCandidate[] = [];
  const pivotsByDegree = new Map<Degree, { pivots: ZigPivot[]; threshold: number }>();
  const seen = new Set<string>();
  let checked = 0;
  let rejected = 0;
  for (const level of degrees) {
    const threshold = zigzagThreshold(bars, level.multiplier);
    if (threshold === null) continue;
    const pivots = findPivots(bars, threshold);
    pivotsByDegree.set(level.degree, { pivots, threshold });
    if (pivots.length < 2) continue;
    const lastPivot = pivots.at(-1) as ZigPivot;
    // 마지막 극점은 아직 확정 전이다. 그 뒤로 기준의 40% 이상 되돌렸으면 "그 파동이 끝났다"는 해석도 함께 본다.
    const lastClose = lastBar?.close ?? lastPivot.price;
    const pulledBack = Math.abs(lastClose / lastPivot.price - 1) >= threshold * 0.4;
    const states = lastPivot.provisional ? (pulledBack ? [true, false] : [true]) : [false];
    const take = (count: number) => pivots.slice(pivots.length - count);
    const add = (labels: string[], pts: ZigPivot[], made: Built | null, developing: boolean) => {
      checked += 1;
      if (!made) {
        rejected += 1;
        return;
      }
      // 크기가 달라도 시작점만 다르고 나머지 고점·저점이 같으면 같은 해석으로 보고 점수 높은 것 하나만 남긴다.
      const signature = `${made.kind}:${developing ? "d" : "e"}:${labels.join("")}:${pts.slice(1).map((p) => p.index).join(",")}`;
      const confidence = Math.round(clamp(made.score + (pulledBack && !developing ? 5 : 0), 5, 90));
      const dup = built.findIndex((c) => c.id.endsWith(signature));
      if (seen.has(signature) && (dup < 0 || (built[dup]?.confidence ?? 0) >= confidence)) return;
      if (dup >= 0) built.splice(dup, 1);
      seen.add(signature);
      seen.add(signature);
      const points: WavePoint[] = pts.map((pivot, i) => ({ label: labels[i] ?? "", index: pivot.index, date: pivot.date, price: pivot.price }));
      const first = points[0];
      const lastPoint = points.at(-1);
      const { score: _score, ...rest } = made;
      void _score;
      built.push({
        ...rest,
        degree: level.degree,
        degreeName: level.name,
        thresholdPct: round(threshold * 100, 2),
        stage: `${level.name} · ${made.stage}`,
        id: `${level.degree}|${signature}`,
        points,
        confidence,
        summary: `${level.name} ${made.stage}. ${first?.date.slice(0, 10)}(${labels[0]})부터 ${lastPoint?.date.slice(0, 10)}(${labels.at(-1)})까지. 무효화 ${round(made.invalidation.price, 4)}.`,
      });
    };
    for (const developing of states) {
      for (let count = 2; count <= 6; count += 1) {
        if (pivots.length < count) break;
        const pts = take(count);
        add(IMPULSE_LABELS.slice(0, count), pts, impulse(pts.map((p) => p.price), developing, pts.map((p) => p.index)), developing);
      }
      for (let count = 3; count <= 4; count += 1) {
        if (pivots.length < count) break;
        const pts = take(count);
        add(ZIGZAG_LABELS.slice(0, count), pts, zigzag(pts.map((p) => p.price), developing), developing);
      }
    }
  }
  const base0 = pivotsByDegree.get("minor") ?? [...pivotsByDegree.values()][0];
  if (!base0) return { ...base, missing: ["ATR_UNMEASURED"] };
  const result: ElliottResult = { ...base, thresholdPct: round(base0.threshold * 100, 2), pivots: base0.pivots };
  if (base0.pivots.length < 3 && !built.length) return { ...result, missing: ["TOO_FEW_SWINGS"] };
  built.sort((a, b) => b.confidence - a.confidence || b.points.length - a.points.length);
  const candidates = built.slice(0, 3);
  const topLevel = candidates[0] ? pivotsByDegree.get(candidates[0].degree) : undefined;
  if (topLevel) {
    result.pivots = topLevel.pivots;
    result.thresholdPct = round(topLevel.threshold * 100, 2);
  }
  const quality: Quality = bars.length >= FULL_BARS ? "MEASURED" : "PARTIAL";
  return {
    ...result,
    quality: candidates.length ? quality : "PARTIAL",
    missing: [...(bars.length < FULL_BARS ? ["SHORT_HISTORY"] : []), ...(candidates.length ? [] : ["NO_CANDIDATE_PASSED_RULES"])],
    candidates,
    checked,
    rejected,
  };
}
