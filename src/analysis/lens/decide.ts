// AI 렌즈 판단 — 원본 AGENT_PROMPT.md의 decision_rules를 규칙으로 옮긴 것(AI 호출 없음, 비용 0원) (2026-12-06, owner: claude).
// 결과는 참고용 판단(LONG/SHORT/WAIT/SKIP)이다. 주문하지 않는다. 매매 결정은 소유자가 한다.
import type { LensBar, LensOptions } from "./engine.js";
import { DEFAULT_LENS_OPTIONS } from "./engine.js";

export type LensDecision = "LONG" | "SHORT" | "WAIT" | "SKIP";

export type DecisionRules = {
  /** 상위 시간대 바이어스와 반대 방향은 하지 않는다(원본 my_rules 기본 yes) */
  noCounterHtf: boolean;
  /** 목표 2 기준 최소 손익비(원본 기본 2.0) */
  minRewardRiskT2: number;
  /** "형성 중"으로 볼 점수 폭(문턱 아래 이 점수 안이면 WAIT) */
  formingBand: number;
  /** 포지션 크기 계산(원본 my_rules: 계좌·1회 위험 %) */
  accountUsd: number;
  riskPct: number;
};

export const DEFAULT_DECISION_RULES: DecisionRules = { noCounterHtf: true, minRewardRiskT2: 2.0, formingBand: 10, accountUsd: 1000, riskPct: 1 };

export type LensSignal = {
  time: string;
  decision: LensDecision;
  side: "LONG" | "SHORT" | null;
  confidence: number;
  entry: number | null;
  stop: number | null;
  target1: number | null;
  target2: number | null;
  rewardRiskT2: number | null;
  /** 포지션 크기 = (계좌 × 위험%) ÷ |진입-손절|, 내림(소수 4자리) */
  positionSizeUnits: number | null;
  riskAmount: number | null;
  reasons: string[];
  concerns: string[];
  missing: string | null;
};

const factorNamesKo: Record<string, string> = { trend: "추세", momentum: "모멘텀", strength: "강도(ADX)", volume: "거래량", htf: "상위 시간대" };

function weakFactors(f: Record<string, number>): string[] {
  return Object.entries(f).filter(([, v]) => v < 12).map(([k]) => factorNamesKo[k] ?? k);
}

/** 한 봉(확정봉)에 대한 판단. 셋업 이벤트가 있는 봉에서만 LONG/SHORT를 낸다(원본 규칙 1번). */
export function decideLens(bar: LensBar, options: Partial<LensOptions> = {}, rules: DecisionRules = DEFAULT_DECISION_RULES): LensSignal {
  const o = { ...DEFAULT_LENS_OPTIONS, ...options };
  const empty: LensSignal = { time: bar.time, decision: "WAIT", side: null, confidence: 0, entry: null, stop: null, target1: null, target2: null, rewardRiskT2: null, positionSizeUnits: null, riskAmount: null, reasons: [], concerns: [], missing: null };
  if (!bar.ready || bar.longScore === null || bar.shortScore === null || !bar.longFactors || !bar.shortFactors) {
    return { ...empty, missing: "지표 계산에 필요한 봉이 아직 부족합니다(준비 중)." };
  }
  const setupSide = bar.event === "LONG_SETUP" ? "LONG" : bar.event === "SHORT_SETUP" ? "SHORT" : null;
  const side = setupSide ?? (bar.longScore >= bar.shortScore ? "LONG" : "SHORT");
  const score = side === "LONG" ? bar.longScore : bar.shortScore;
  const factors = side === "LONG" ? bar.longFactors : bar.shortFactors;
  const weak = weakFactors(factors as unknown as Record<string, number>);
  const concerns: string[] = [];
  if (weak.length) concerns.push(`약한 요인: ${weak.join("·")}`);

  // SKIP 규칙
  if (bar.regime === "HIGH_VOLATILITY") return { ...empty, decision: "SKIP", side, concerns: ["변동성 극단(ATR 상위 10%) 구간"], missing: null };
  const against = (side === "LONG" && bar.htfBias === "DOWN") || (side === "SHORT" && bar.htfBias === "UP");
  if (rules.noCounterHtf && against) {
    return { ...empty, decision: setupSide ? "SKIP" : "WAIT", side, concerns: [`상위 시간대 바이어스(${bar.htfBias})와 반대 방향`], missing: setupSide ? null : "상위 시간대 방향 일치" };
  }
  if (setupSide && bar.trade.entry !== null && bar.trade.stop !== null && bar.trade.target2 !== null) {
    const risk = Math.abs(bar.trade.entry - bar.trade.stop);
    const rr = risk > 0 ? Math.abs(bar.trade.target2 - bar.trade.entry) / risk : null;
    if (rr === null || rr < rules.minRewardRiskT2) return { ...empty, decision: "SKIP", side, rewardRiskT2: rr, concerns: ["목표 2 손익비가 기준 미만"] };
    // 목표 1 앞을 막는 구조 레벨(직전 스윙)
    const blocker = side === "LONG" ? bar.structure.lastSwingHigh : bar.structure.lastSwingLow;
    const t1 = bar.trade.target1!;
    const blocked = blocker !== null && (side === "LONG" ? blocker > bar.trade.entry && blocker < t1 : blocker < bar.trade.entry && blocker > t1);
    if (blocked) concerns.push(`목표 1 앞에 직전 스윙 ${side === "LONG" ? "고점" : "저점"}(${Math.round(blocker! * 100) / 100})`);
    const aligned = weak.length === 0;
    let confidence = Math.min(score, 100) - weak.length * 8 - (blocked ? 15 : 0);
    if (!aligned || blocked) confidence = Math.min(confidence, 80); // 원본: 80 초과는 모든 요인 정렬·막힘 없음일 때만
    const reasons = [
      `${side === "LONG" ? "LONG" : "SHORT"} 점수 ${score}점이 문턱 ${o.scoreThreshold}점을 넘음`,
      `국면 ${bar.regime}, 상위 시간대 ${bar.htfBias}`,
      bar.structure.event !== "NONE" ? `구조 돌파(${bar.structure.event})` : `구조 ${bar.structure.bias}`,
    ];
    const riskAmount = Math.round(rules.accountUsd * rules.riskPct) / 100;
    const positionSizeUnits = risk > 0 ? Math.floor((riskAmount / risk) * 10000) / 10000 : null;
    return { time: bar.time, decision: side, side, confidence: Math.max(0, Math.round(confidence)), entry: bar.trade.entry, stop: bar.trade.stop, target1: bar.trade.target1, target2: bar.trade.target2, rewardRiskT2: rr === null ? null : Math.round(rr * 100) / 100, positionSizeUnits, riskAmount, reasons, concerns, missing: null };
  }
  // 셋업이 없는 봉: 형성 중이면 무엇이 빠졌는지 말한다
  if (score >= o.scoreThreshold - rules.formingBand) {
    const missing = score >= o.scoreThreshold
      ? "점수는 문턱 이상이지만 이번 봉에서 새로 넘은 것이 아님(이미 진행 중이거나 국면 조건 불충족)"
      : `점수 ${score}점 — 문턱 ${o.scoreThreshold}점까지 ${o.scoreThreshold - score}점 부족${weak.length ? `(약한 요인: ${weak.join("·")})` : ""}`;
    return { ...empty, side, confidence: 0, concerns, missing };
  }
  return { ...empty, side: null, missing: "뚜렷한 우위 없음" };
}
