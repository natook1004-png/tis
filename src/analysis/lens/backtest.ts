// AI 렌즈 과거 검증 — 확정봉을 한 봉씩 진행하며 판단(decideLens)이 LONG/SHORT일 때만 가상 거래를 연다 (2026-12-06, owner: claude).
// 모의 계산일 뿐 주문하지 않는다. 결과는 R(위험 1단위) 기준이고, 수수료를 뺀 값(net)도 함께 낸다.
import type { Bar } from "../bars.js";
import { decideLens, DEFAULT_DECISION_RULES, type DecisionRules, type LensDecision } from "./decide.js";
import { computeLens, DEFAULT_LENS_OPTIONS, type LensOptions } from "./engine.js";

export type Management = "indicator" | "halfAtT1";

export type LensTradeResult = {
  side: "LONG" | "SHORT";
  openedAt: string;
  closedAt: string | null;
  entry: number;
  stop: number;
  target1: number;
  target2: number;
  exit: "TARGET_2" | "STOP" | "STOP_AFTER_T1" | "BREAKEVEN_AFTER_T1" | "REPLACED" | "OPEN";
  grossR: number | null;
  netR: number | null;
  confidence: number;
};

export type LensBacktestSummary = {
  management: Management;
  trades: number;
  closed: number;
  wins: number;
  losses: number;
  winRate: number | null;
  totalR: number | null;
  totalNetR: number | null;
  avgR: number | null;
  profitFactor: number | null;
  maxDrawdownR: number | null;
};

export type LensBacktest = {
  bars: number;
  readyBars: number;
  from: string | null;
  to: string | null;
  setups: number;
  decisions: Record<LensDecision, number>;
  feePctPerSide: number;
  results: Record<Management, LensBacktestSummary>;
  recentTrades: LensTradeResult[];
  note: string;
};

const round = (v: number | null, d = 2): number | null => (v === null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

export function summarizeTrades(management: Management, trades: LensTradeResult[]): LensBacktestSummary {
  const closed = trades.filter((t) => t.grossR !== null);
  const rs = closed.map((t) => t.grossR!);
  const net = closed.map((t) => t.netR!);
  const wins = rs.filter((r) => r > 0).length;
  const losses = rs.filter((r) => r < 0).length;
  const gainSum = rs.filter((r) => r > 0).reduce((a, b) => a + b, 0);
  const lossSum = -rs.filter((r) => r < 0).reduce((a, b) => a + b, 0);
  let peak = 0, eq = 0, mdd = 0;
  for (const r of net) { eq += r; peak = Math.max(peak, eq); mdd = Math.max(mdd, peak - eq); }
  const total = rs.reduce((a, b) => a + b, 0);
  return {
    management,
    trades: trades.length,
    closed: closed.length,
    wins,
    losses,
    winRate: closed.length ? round((wins / closed.length) * 100, 1) : null,
    totalR: closed.length ? round(total) : null,
    totalNetR: closed.length ? round(net.reduce((a, b) => a + b, 0)) : null,
    avgR: closed.length ? round(total / closed.length) : null,
    profitFactor: lossSum > 0 ? round(gainSum / lossSum) : gainSum > 0 ? null : null,
    maxDrawdownR: closed.length ? round(mdd) : null,
  };
}

type Open = { side: "LONG" | "SHORT"; i: number; openedAt: string; entry: number; stop: number; t1: number; t2: number; t1Hit: boolean; confidence: number };

function simulate(bars: readonly Bar[], signals: { i: number; side: "LONG" | "SHORT"; entry: number; stop: number; t1: number; t2: number; confidence: number }[], management: Management, feePct: number): LensTradeResult[] {
  const out: LensTradeResult[] = [];
  const bySignal = new Map(signals.map((s) => [s.i, s]));
  let open: Open | null = null;
  const close = (o: Open, at: string | null, exit: LensTradeResult["exit"], grossR: number | null) => {
    const risk = Math.abs(o.entry - o.stop);
    const feeR = risk > 0 ? (2 * o.entry * feePct) / 100 / risk : 0;
    out.push({ side: o.side, openedAt: o.openedAt, closedAt: at, entry: o.entry, stop: o.stop, target1: o.t1, target2: o.t2, exit, grossR: round(grossR), netR: grossR === null ? null : round(grossR - feeR), confidence: o.confidence });
  };
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    if (open && i > open.i) {
      const o: Open = open;
      const long = o.side === "LONG";
      const risk = Math.abs(o.entry - o.stop);
      const hitStop = long ? b.low <= (management === "halfAtT1" && o.t1Hit ? o.entry : o.stop) : b.high >= (management === "halfAtT1" && o.t1Hit ? o.entry : o.stop);
      const hitT2 = long ? b.high >= o.t2 : b.low <= o.t2;
      const hitT1 = long ? b.high >= o.t1 : b.low <= o.t1;
      const t2R = Math.abs(o.t2 - o.entry) / risk;
      const t1R = Math.abs(o.t1 - o.entry) / risk;
      if (hitStop) {
        if (management === "halfAtT1" && o.t1Hit) close(o, b.date, "BREAKEVEN_AFTER_T1", t1R / 2);
        else close(o, b.date, o.t1Hit ? "STOP_AFTER_T1" : "STOP", -1);
        open = null;
      } else if (hitT2) {
        close(o, b.date, "TARGET_2", management === "halfAtT1" ? (o.t1Hit ? t1R / 2 : t1R / 2) + t2R / 2 : t2R);
        open = null;
      } else if (hitT1 && !o.t1Hit) {
        o.t1Hit = true;
      }
    }
    const s = bySignal.get(i);
    if (s) {
      if (open && open.side === s.side) continue; // 같은 방향 진행 중이면 무시
      if (open) {
        // 반대 신호: 이 봉 종가로 정리
        const o: Open = open;
        const risk = Math.abs(o.entry - o.stop);
        const move = (o.side === "LONG" ? b.close - o.entry : o.entry - b.close) / risk;
        const t1R = Math.abs(o.t1 - o.entry) / risk;
        const r = management === "halfAtT1" && o.t1Hit ? t1R / 2 + move / 2 : move;
        close(o, b.date, "REPLACED", r);
      }
      open = { side: s.side, i, openedAt: b.date, entry: s.entry, stop: s.stop, t1: s.t1, t2: s.t2, t1Hit: false, confidence: s.confidence };
    }
  }
  if (open) out.push({ side: open.side, openedAt: open.openedAt, closedAt: null, entry: open.entry, stop: open.stop, target1: open.t1, target2: open.t2, exit: "OPEN", grossR: null, netR: null, confidence: open.confidence });
  return out;
}

export type BacktestWindow = { from?: string | null; to?: string | null };
const inWindow = (time: string, w?: BacktestWindow) => (!w?.from || time >= w.from) && (!w?.to || time <= `${w.to}T23:59:59.999Z`);

export { simulate };

/** 전체 거래 목록(지표 청산 방식). 매매일지 기록용(2026-12-06). */
export function lensTrades(bars: readonly Bar[], opts: { options?: Partial<LensOptions>; rules?: DecisionRules; feePctPerSide?: number } = {}): LensTradeResult[] {
  const options = { ...DEFAULT_LENS_OPTIONS, ...(opts.options ?? {}) };
  const rules = opts.rules ?? DEFAULT_DECISION_RULES;
  const lens = computeLens(bars, options);
  const signals: { i: number; side: "LONG" | "SHORT"; entry: number; stop: number; t1: number; t2: number; confidence: number }[] = [];
  lens.forEach((lb, i) => {
    if (lb.event !== "LONG_SETUP" && lb.event !== "SHORT_SETUP") return;
    const d = decideLens(lb, options, rules);
    if ((d.decision === "LONG" || d.decision === "SHORT") && d.entry !== null && d.stop !== null && d.target1 !== null && d.target2 !== null) {
      signals.push({ i, side: d.decision, entry: d.entry, stop: d.stop, t1: d.target1, t2: d.target2, confidence: d.confidence });
    }
  });
  return simulate(bars, signals, "indicator", opts.feePctPerSide ?? 0.05);
}

export function backtestLens(bars: readonly Bar[], opts: { options?: Partial<LensOptions>; rules?: DecisionRules; feePctPerSide?: number; recent?: number; window?: BacktestWindow } = {}): LensBacktest {
  const options = { ...DEFAULT_LENS_OPTIONS, ...(opts.options ?? {}) };
  const rules = opts.rules ?? DEFAULT_DECISION_RULES;
  const fee = opts.feePctPerSide ?? 0.05;
  const lens = computeLens(bars, options);
  const decisions: Record<LensDecision, number> = { LONG: 0, SHORT: 0, WAIT: 0, SKIP: 0 };
  const signals: { i: number; side: "LONG" | "SHORT"; entry: number; stop: number; t1: number; t2: number; confidence: number }[] = [];
  let setups = 0;
  lens.forEach((lb, i) => {
    if (lb.event !== "LONG_SETUP" && lb.event !== "SHORT_SETUP") return;
    if (!inWindow(lb.time, opts.window)) return;
    setups += 1;
    const d = decideLens(lb, options, rules);
    decisions[d.decision] += 1;
    if ((d.decision === "LONG" || d.decision === "SHORT") && d.entry !== null && d.stop !== null && d.target1 !== null && d.target2 !== null) {
      signals.push({ i, side: d.decision, entry: d.entry, stop: d.stop, t1: d.target1, t2: d.target2, confidence: d.confidence });
    }
  });
  const ind = simulate(bars, signals, "indicator", fee);
  const half = simulate(bars, signals, "halfAtT1", fee);
  const ready = lens.filter((l) => l.ready && inWindow(l.time, opts.window));
  return {
    bars: bars.length,
    readyBars: ready.length,
    from: ready[0]?.time ?? null,
    to: ready[ready.length - 1]?.time ?? null,
    setups,
    decisions,
    feePctPerSide: fee,
    results: { indicator: summarizeTrades("indicator", ind), halfAtT1: summarizeTrades("halfAtT1", half) },
    recentTrades: half.slice(-(opts.recent ?? 20)),
    note: "모의 계산(주문 없음). 진입=신호 봉 종가, 같은 봉에서 손절·목표가 함께 닿으면 손절로 본다. indicator=목표2 또는 손절에서 전량 청산, halfAtT1=목표1에서 절반 익절 후 손절을 진입가로 이동. 슬리피지·펀딩비는 빠져 있다. 과거 결과는 미래를 보장하지 않는다.",
  };
}
