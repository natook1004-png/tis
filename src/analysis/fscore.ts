import { finiteNumber, round, type Quality } from "../number.js";

/**
 * 피오트로스키 F-Score (Piotroski 2000, "Value Investing: The Use of Historical Financial
 * Statement Information to Separate Winners from Losers") 9개 신호.
 *
 * 영학AI 레거시 `tis3-decision-engine.js`의 `scorePiotroskiFScore`를 그대로 옮긴 것이다.
 * 결과가 같아야 하며(test/fscore.test.ts 의 레거시 대조 시험), 채점 해석을 바꾸려면
 * 소유자 화이트페이퍼 결정이 필요하다(아래 FSCORE_OPEN_QUESTIONS).
 *
 * 입력은 같은 기준(예: 총자산으로 나눈 값)으로 맞춰 넣는다. 값이 없으면 그 신호는
 * 측정 안 됨이고 0점으로 세지 않는다. 9개가 모두 측정됐을 때만 fScore 를 낸다.
 */
export interface FScorePeriod {
  roa?: unknown;
  cfo?: unknown;
  netIncome?: unknown;
  leverage?: unknown;
  currentRatio?: unknown;
  sharesOutstanding?: unknown;
  grossMargin?: unknown;
  assetTurnover?: unknown;
}

export interface FScoreInput {
  current?: FScorePeriod;
  prior?: FScorePeriod;
  priorFScore?: unknown;
}

export interface FScoreSignal {
  measured: boolean;
  pass: boolean | null;
}

export const FSCORE_SIGNALS = [
  "roaPositive",
  "cfoPositive",
  "roaImproved",
  "accrualQuality",
  "leverageDown",
  "liquidityUp",
  "noDilution",
  "grossMarginUp",
  "assetTurnoverUp",
] as const;

export type FScoreSignalName = (typeof FSCORE_SIGNALS)[number];

/** 논문 정의와 해석이 갈릴 수 있는 곳. 지금은 레거시 동작을 유지하고, 바꾸려면 소유자 결정. */
export const FSCORE_OPEN_QUESTIONS = [
  {
    signal: "leverageDown",
    legacy: "올해 장기부채비율 < 작년일 때만 1점. 둘 다 0(무차입)이면 0점.",
    alternative: "무차입이 유지되면 1점으로 보는 구현도 있음.",
  },
  {
    signal: "noDilution",
    legacy: "올해 발행주식수 <= 작년이면 1점(주식수로 판단).",
    alternative: "논문은 '지난 1년간 보통주 발행 여부'. 자사주 매입과 신주 발행이 겹치면 결과가 다를 수 있음.",
  },
  {
    signal: "accrualQuality",
    legacy: "영업현금흐름 > 순이익이면 1점(같은 기준 값이라고 가정).",
    alternative: "논문은 CFO/기초총자산 > ROA. 입력을 총자산으로 나눠 넣으면 같음.",
  },
] as const;

function compare(current: unknown, prior: unknown, kind: "gt" | "lt" | "lte"): FScoreSignal {
  const a = finiteNumber(current);
  const b = finiteNumber(prior);
  if (a === null || b === null) return { measured: false, pass: null };
  if (kind === "gt") return { measured: true, pass: a > b };
  if (kind === "lt") return { measured: true, pass: a < b };
  return { measured: true, pass: a <= b };
}

function positive(value: unknown): FScoreSignal {
  const n = finiteNumber(value);
  return n === null ? { measured: false, pass: null } : { measured: true, pass: n > 0 };
}

export function scorePiotroskiFScore(input: FScoreInput = {}) {
  const current = input.current ?? {};
  const prior = input.prior ?? {};
  const cfo = finiteNumber(current.cfo);
  const netIncome = finiteNumber(current.netIncome);
  const signals: Record<FScoreSignalName, FScoreSignal> = {
    roaPositive: positive(current.roa),
    cfoPositive: positive(current.cfo),
    roaImproved: compare(current.roa, prior.roa, "gt"),
    accrualQuality:
      cfo === null || netIncome === null ? { measured: false, pass: null } : { measured: true, pass: cfo > netIncome },
    leverageDown: compare(current.leverage, prior.leverage, "lt"),
    liquidityUp: compare(current.currentRatio, prior.currentRatio, "gt"),
    noDilution: compare(current.sharesOutstanding, prior.sharesOutstanding, "lte"),
    grossMarginUp: compare(current.grossMargin, prior.grossMargin, "gt"),
    assetTurnoverUp: compare(current.assetTurnover, prior.assetTurnover, "gt"),
  };
  const rows = Object.values(signals);
  const measured = rows.filter((s) => s.measured).length;
  const points = rows.filter((s) => s.measured && s.pass).length;
  // 레거시 기준: 9개 모두 MEASURED, 5개 이상 PARTIAL, 그 밖은 UNMEASURED
  const quality: Quality = measured === 9 ? "MEASURED" : measured >= 5 ? "PARTIAL" : "UNMEASURED";
  const fScore = measured === 9 ? points : null;
  const normalizedScore = measured ? round((points / measured) * 100, 1) : null;
  const priorFScore = finiteNumber(input.priorFScore);
  const deltaFScore = fScore !== null && priorFScore !== null ? fScore - priorFScore : null;
  return {
    mode: "PIOTROSKI_F_SCORE" as const,
    engine: "TIS_F_SCORE",
    ruleStatus: "LEGACY_PORT_PENDING_OWNER_REVIEW",
    fScore,
    partialPoints: points,
    measuredSignals: measured,
    coverage: measured / 9,
    normalizedScore,
    deltaFScore,
    quality,
    signals,
    orderPlaced: false as const,
  };
}
