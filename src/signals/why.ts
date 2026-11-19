import type { Bar } from "../analysis/bars.js";
import type { Quality } from "../number.js";

export type WhyComponent = {
  id: string;
  labelKo: string;
  value: number | boolean | null;
  threshold: string;
  passed: boolean | null;
};

export type WhyCard = {
  type: "tis5" | "reversal256";
  ticker: string;
  date: string;
  score: number | null;
  entryPrice: number | null;
  signal: string;
  quality: Quality;
  components: WhyComponent[];
  summaryKo: string;
};

type LegacyLike = {
  score: number | null;
  quality: Quality;
  componentScores: Record<string, number | null>;
  missing: string[];
};

type ReversalLike = {
  signal: string;
  quality: Quality;
  checks: Record<string, boolean | null> | null;
  metrics: Record<string, number | null> | null;
  dataAsOf: string | null;
};

const TIS_WEIGHTS: Record<string, string> = {
  comprehensiveV4: "전문가 점수의 40%",
  upsideV2: "전문가 점수의 35%",
  upsidePct: "전문가 점수의 25% (100 상한)",
  momentum: "최종 점수의 15%",
  technical: "최종 점수의 15%",
  macro: "최종 점수의 10%",
};

export function whyFromTis5(ticker: string, date: string, entryPrice: number | null, legacy: LegacyLike): WhyCard {
  const components = Object.entries(TIS_WEIGHTS).map(([id, threshold]) => {
    const value = legacy.componentScores[id] ?? null;
    return {
      id,
      labelKo: id,
      value,
      threshold,
      passed: value === null ? null : value >= 0 && (id === "upsidePct" || value <= 100),
    };
  });
  const summaryKo =
    legacy.score === null
      ? `TIS5 점수는 빠진 축이 있어 계산하지 않았습니다. 빠진 값을 0으로 채우지 않습니다.`
      : `TIS5 점수는 ${legacy.score}입니다. 전문가 점수 60%와 모멘텀·기술·매크로 가중의 합입니다.`;
  return {
    type: "tis5",
    ticker,
    date,
    score: legacy.score,
    entryPrice,
    signal: legacy.score === null ? "UNMEASURED" : "TIS5_SCORE",
    quality: legacy.quality,
    components,
    summaryKo,
  };
}

export function whyFromReversal(ticker: string, entryPrice: number | null, reversal: ReversalLike): WhyCard {
  const checks = reversal.checks;
  const metrics = reversal.metrics;
  const components: WhyComponent[] = [
    component("reversalStack", "112 < 224 < 448", checks?.reversalStack ?? null, "112일선 < 224일선 < 448일선", metrics?.ma112 ?? null),
    component("base", "20일 고저 범위 25% 이하", checks?.base ?? null, "base20RangePct <= 25", metrics?.base20RangePct ?? null),
    component("flatOrRising112", "112일선이 20거래일 전보다 1% 초과 하락하지 않음", checks?.flatOrRising112 ?? null, "ma112 >= ma112Prior20 * 0.99", metrics?.ma112 ?? null),
    component("reclaim", "112일선 재돌파", checks?.reclaim ?? null, "전일 종가 <= 전일 112일선 AND 당일 종가 >= 당일 112일선", null),
    component("volume", "거래량 1.2배", checks?.volume ?? null, "volumeRatio >= 1.2", metrics?.volumeRatio ?? null),
  ];
  const summaryKo =
    reversal.signal === "REVERSAL_CONFIRMED"
      ? "256 반전이 확인됐습니다. 이평 역배열 관찰과 재돌파, 거래량 1.2배를 모두 충족했습니다."
      : reversal.signal === "REVERSAL_WATCH"
        ? "256 반전은 관찰 단계입니다. 이평 스택은 맞지만 재돌파 또는 거래량이 아직입니다."
        : reversal.signal === "NO_256_REVERSAL"
          ? "256 반전 조건이 아닙니다. 관찰 스택을 충족하지 못했습니다."
          : "256 반전을 판정할 일봉이 부족하거나 측정하지 못했습니다.";
  const fired = components.filter((item) => item.passed === true).length;
  const known = components.filter((item) => item.passed !== null).length;
  const score = known === components.length ? Math.round((fired / components.length) * 1000) / 10 : null;
  return {
    type: "reversal256",
    ticker,
    date: reversal.dataAsOf?.slice(0, 10) ?? "",
    score,
    entryPrice,
    signal: reversal.signal,
    quality: reversal.quality,
    components,
    summaryKo,
  };
}

export function cardsFromEvaluation(input: {
  ticker: string;
  bars: readonly Bar[];
  legacy: LegacyLike;
  reversal: ReversalLike;
}): WhyCard[] {
  const entry = input.bars.at(-1)?.close ?? null;
  const date = input.bars.at(-1)?.date.slice(0, 10) ?? "";
  return [whyFromTis5(input.ticker, date, entry, input.legacy), whyFromReversal(input.ticker, entry, input.reversal)];
}

export function isRecordable(card: WhyCard): boolean {
  if (card.entryPrice === null || !(card.entryPrice > 0) || !card.date || !card.ticker) return false;
  if (card.type === "tis5") return card.quality === "MEASURED" && card.score !== null;
  return card.signal === "REVERSAL_CONFIRMED" || card.signal === "REVERSAL_WATCH";
}

function component(id: string, labelKo: string, passed: boolean | null, threshold: string, value: number | null): WhyComponent {
  return { id, labelKo, value: value ?? passed, threshold, passed };
}
