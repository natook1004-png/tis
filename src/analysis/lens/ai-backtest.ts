// 규칙 판단 vs AI 판단 비교 검증 (2026-12-06, owner: claude).
// 같은 셋업 목록을 두고, 규칙이 고른 거래와 AI가 고른 거래를 같은 방식으로 모의 계산해 나란히 낸다. 주문 없음.
import type { Bar } from "../bars.js";
import type { AiDecision, AiJudge } from "./ai-judge.js";
import { simulate, summarizeTrades, type BacktestWindow, type LensBacktestSummary, type Management } from "./backtest.js";
import { decideLens } from "./decide.js";
import { computeLens, DEFAULT_LENS_OPTIONS, type LensOptions } from "./engine.js";
import { buildAgentPacket } from "./packet.js";

export type AiCache = { get(key: string): Promise<AiDecision | null>; put(key: string, value: AiDecision): Promise<void> };

export type SetupRow = {
  time: string;
  event: string;
  rule: { decision: string; confidence: number };
  ai: { decision: string; confidence: number; reasons: string[]; concerns: string[]; model: string } | null;
};

export type CompareResult = {
  window: BacktestWindow;
  setups: number;
  aiAsked: number;
  aiAnswered: number;
  aiCapped: boolean;
  rule: Record<Management, LensBacktestSummary>;
  ai: Record<Management, LensBacktestSummary> | null;
  rows: SetupRow[];
  note: string;
};

export async function compareRuleVsAi(
  symbol: string,
  timeframe: string,
  bars: readonly Bar[],
  judge: AiJudge | null,
  opts: { options?: Partial<LensOptions>; window?: BacktestWindow; cache?: AiCache; maxCalls?: number; feePctPerSide?: number; cacheTag?: string } = {},
): Promise<CompareResult> {
  const options = { ...DEFAULT_LENS_OPTIONS, ...(opts.options ?? {}) };
  const fee = opts.feePctPerSide ?? 0.05;
  const maxCalls = opts.maxCalls ?? 40;
  const lens = computeLens(bars, options);
  const w = opts.window ?? {};
  const inW = (t: string) => (!w.from || t >= w.from) && (!w.to || t <= `${w.to}T23:59:59.999Z`);
  type Sig = { i: number; side: "LONG" | "SHORT"; entry: number; stop: number; t1: number; t2: number; confidence: number };
  const ruleSigs: Sig[] = [];
  const aiSigs: Sig[] = [];
  const rows: SetupRow[] = [];
  let asked = 0, answered = 0, capped = false;
  for (let i = 0; i < lens.length; i++) {
    const lb = lens[i]!;
    if ((lb.event !== "LONG_SETUP" && lb.event !== "SHORT_SETUP") || !inW(lb.time)) continue;
    const d = decideLens(lb, options);
    const base = { i, entry: lb.trade.entry!, stop: lb.trade.stop!, t1: lb.trade.target1!, t2: lb.trade.target2! };
    if (d.decision === "LONG" || d.decision === "SHORT") ruleSigs.push({ ...base, side: d.decision, confidence: d.confidence });
    let ai: AiDecision | null = null;
    if (judge) {
      const key = `lens:ai:v1:${opts.cacheTag ?? "default"}:${symbol}:${timeframe}:${lb.time}`;
      ai = opts.cache ? await opts.cache.get(key) : null;
      if (!ai) {
        if (asked >= maxCalls) capped = true;
        else {
          asked += 1;
          ai = await judge(buildAgentPacket(symbol, timeframe, bars, lens, i));
          if (ai && opts.cache) await opts.cache.put(key, ai);
        }
      }
      if (ai) {
        answered += 1;
        // AI는 셋업 방향과 같은 쪽만 거래로 인정(반대 방향을 지어내지 않게)
        const setupSide = lb.event === "LONG_SETUP" ? "LONG" : "SHORT";
        if (ai.decision === setupSide) aiSigs.push({ ...base, side: setupSide, confidence: ai.confidence });
      }
    }
    rows.push({ time: lb.time, event: lb.event, rule: { decision: d.decision, confidence: d.confidence }, ai });
  }
  const both = (sigs: Sig[]) => ({ indicator: summarizeTrades("indicator", simulate(bars, sigs, "indicator", fee)), halfAtT1: summarizeTrades("halfAtT1", simulate(bars, sigs, "halfAtT1", fee)) });
  return {
    window: w,
    setups: rows.length,
    aiAsked: asked,
    aiAnswered: answered,
    aiCapped: capped,
    rule: both(ruleSigs),
    ai: judge && answered ? both(aiSigs) : null,
    rows,
    note: "같은 셋업에서 규칙 판단과 AI 판단(무료 모델)이 고른 거래를 같은 방식으로 모의 계산. AI 답이 없는 셋업은 AI 쪽에서 거래하지 않은 것으로 본다. 주문 없음, 과거 결과는 미래를 보장하지 않음.",
  };
}
