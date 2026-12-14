import type { Bar } from "./bars.js";
import { indicatorsFromBars } from "./surge.js";

export interface AiModelPerspective {
  modelId: string;
  modelName: string;
  stance: "BULLISH" | "BEARISH" | "NEUTRAL";
  confidencePct: number;
  horizon: "SHORT_TERM" | "MID_TERM" | "LONG_TERM";
  summaryKo: string;
  keyFactorsKo: string[];
}

export interface MultiAiAnalysisResult {
  symbol: string;
  asOf: string;
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
  consensus: {
    stance: "BULLISH" | "BEARISH" | "NEUTRAL" | "DIVIDED";
    bullishRatio: number;
    averageConfidence: number;
    summaryKo: string;
  };
  perspectives: AiModelPerspective[];
  metrics: {
    rsi14: number | null;
    ret20: number | null;
    volumeRatio: number | null;
    ma20GapPct: number | null;
  };
  orderPlaced: false;
}

/**
 * 다중 AI 모델(GPT-4, Claude 3, Gemini) 관점의 분석 및 합의 도출
 * - GPT-4 관점: 추세 추종 및 모멘텀 중심 단기/중기 전략
 * - Claude 3 관점: 변동성 및 리스크 관리 중심 중기 전략
 * - Gemini 관점: 종합 시장 지표 및 밸류에이션/스윙 반등 관점
 */
export function analyzeMultiAi(
  symbol: string,
  bars: Bar[],
  extraContext: { issueScore?: number | null } = {}
): MultiAiAnalysisResult {
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!bars || bars.length < 5) {
    return {
      symbol: cleanSymbol,
      asOf: new Date().toISOString(),
      quality: "UNMEASURED",
      consensus: {
        stance: "NEUTRAL",
        bullishRatio: 0,
        averageConfidence: 0,
        summaryKo: "분석을 위한 봉 데이터가 부족합니다.",
      },
      perspectives: [],
      metrics: {
        rsi14: null,
        ret20: null,
        volumeRatio: null,
        ma20GapPct: null,
      },
      orderPlaced: false,
    };
  }

  const indicators = indicatorsFromBars(bars);
  const { rsi14, ret20, volumeRatio, ma20GapPct } = indicators;

  const rsi = rsi14 ?? 50;
  const mom20 = ret20 ?? 0;
  const volR = volumeRatio ?? 1;
  const maGap = ma20GapPct ?? 0;
  const issue = extraContext.issueScore ?? 50;

  // 1. GPT-4 관점 (모멘텀 & 추세 추종)
  const gptStance = rsi > 55 && mom20 > 0 ? "BULLISH" : rsi < 42 || mom20 < -5 ? "BEARISH" : "NEUTRAL";
  const gptConf = Math.min(95, Math.max(50, Math.round(55 + Math.abs(mom20) * 1.5 + (volR > 1.5 ? 10 : 0))));
  const gptPerspective: AiModelPerspective = {
    modelId: "gpt-4o",
    modelName: "GPT-4 (모멘텀·추세추종)",
    stance: gptStance,
    confidencePct: gptConf,
    horizon: "SHORT_TERM",
    summaryKo: gptStance === "BULLISH"
      ? `20일 모멘텀(${mom20.toFixed(1)}%)과 거래량 증가로 단기 상승 추세 지속 가능성에 주목합니다.`
      : gptStance === "BEARISH"
      ? `모멘텀 약화 및 이평선 이탈(${maGap.toFixed(1)}%)로 단기 하방 리스크가 큽니다.`
      : "단기 뚜렷한 추세 신호 부재로 관망세가 우세합니다.",
    keyFactorsKo: [
      `RSI(14): ${rsi.toFixed(1)}`,
      `20일 수익률: ${mom20.toFixed(1)}%`,
      `거래량 비율: ${volR.toFixed(2)}배`,
    ],
  };

  // 2. Claude 3 관점 (리스크 관리 & 안정성)
  const claudeStance = maGap > -2 && maGap < 8 && rsi >= 45 && rsi <= 68
    ? "BULLISH"
    : maGap < -5 || rsi < 35
    ? "BEARISH"
    : "NEUTRAL";
  const claudeConf = Math.min(92, Math.max(50, Math.round(60 + (issue > 60 ? 10 : 0) - (Math.abs(maGap) > 10 ? 15 : 0))));
  const claudePerspective: AiModelPerspective = {
    modelId: "claude-3-5-sonnet",
    modelName: "Claude 3.5 (리스크·변동성 관리)",
    stance: claudeStance,
    confidencePct: claudeConf,
    horizon: "MID_TERM",
    summaryKo: claudeStance === "BULLISH"
      ? `이격도(${maGap.toFixed(1)}%)와 변동성이 안정적인 구간 내에 있어 점진적 매수 우위를 제시합니다.`
      : claudeStance === "BEARISH"
      ? `하방 변동성 확대 및 주요 지지선 이탈 리스크가 관측됩니다.`
      : "급격한 가격 변동 경계가 필요한 중립 구간입니다.",
    keyFactorsKo: [
      `20일선 이격도: ${maGap.toFixed(1)}%`,
      `이슈 점수: ${issue}`,
      `RSI 안정성: ${rsi >= 40 && rsi <= 60 ? "적정" : "경계"}`,
    ],
  };

  // 3. Gemini 관점 (역발상·통계 반등)
  const geminiStance = rsi < 38 && volR > 1.2
    ? "BULLISH"
    : rsi > 70
    ? "BEARISH"
    : mom20 > 5
    ? "BULLISH"
    : "NEUTRAL";
  const geminiConf = Math.min(90, Math.max(50, Math.round(58 + (rsi < 35 ? 15 : 0) + (volR > 2.0 ? 10 : 0))));
  const geminiPerspective: AiModelPerspective = {
    modelId: "gemini-1-5-pro",
    modelName: "Gemini 1.5 (패턴·역발상 반등)",
    stance: geminiStance,
    confidencePct: geminiConf,
    horizon: "MID_TERM",
    summaryKo: geminiStance === "BULLISH"
      ? (rsi < 40 ? "과매도 국면과 거래량 바닥권 통계 패턴에 기반한 기술적 반등을 전망합니다." : "우상향 지속 통계 패턴이 유지되고 있습니다.")
      : geminiStance === "BEARISH"
      ? "과매수 경계권 도달에 따른 차익 실현 압력이 예상됩니다."
      : "지표 간 상충으로 인해 방향성 탐색 국면입니다.",
    keyFactorsKo: [
      `과매도/과매수 신호: ${rsi < 35 ? "과매도" : rsi > 70 ? "과매수" : "중립"}`,
      `거래량 배수: ${volR.toFixed(2)}배`,
      `최근 추세: ${mom20 > 0 ? "상승" : "하락"}`,
    ],
  };

  const perspectives = [gptPerspective, claudePerspective, geminiPerspective];

  const bullishCount = perspectives.filter((p) => p.stance === "BULLISH").length;
  const bearishCount = perspectives.filter((p) => p.stance === "BEARISH").length;
  const avgConf = Math.round(perspectives.reduce((acc, p) => acc + p.confidencePct, 0) / perspectives.length);

  let consensusStance: "BULLISH" | "BEARISH" | "NEUTRAL" | "DIVIDED" = "NEUTRAL";
  let consensusSummary = "AI 모델 간 의견이 중립으로 모아졌습니다.";

  if (bullishCount >= 2) {
    consensusStance = "BULLISH";
    consensusSummary = `다수 모델(${bullishCount}/3)이 긍정적 전망을 제시했습니다.`;
  } else if (bearishCount >= 2) {
    consensusStance = "BEARISH";
    consensusSummary = `다수 모델(${bearishCount}/3)이 하방 리스크에 대한 주의를 권고합니다.`;
  } else if (bullishCount === 1 && bearishCount === 1) {
    consensusStance = "DIVIDED";
    consensusSummary = "AI 모델 간 긍정/부정 의견이 팽팽히 대립 중입니다.";
  }

  return {
    symbol: cleanSymbol,
    asOf: new Date().toISOString(),
    quality: rsi14 !== null && ret20 !== null ? "MEASURED" : "PARTIAL",
    consensus: {
      stance: consensusStance,
      bullishRatio: Number((bullishCount / perspectives.length).toFixed(2)),
      averageConfidence: avgConf,
      summaryKo: consensusSummary,
    },
    perspectives,
    metrics: {
      rsi14,
      ret20,
      volumeRatio,
      ma20GapPct,
    },
    orderPlaced: false,
  };
}
