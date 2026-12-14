import type { Bar } from "./analysis/bars.js";
import type { RuntimeEnv } from "./env.js";
import { loadDailyBars } from "./market/router.js";
import { indicatorsFromBars } from "./analysis/surge.js";

export interface AiModelPerspective {
  modelId: "gpt-4" | "claude-3-sonnet" | "gemini-1-5-pro";
  modelName: string;
  specialty: string;
  stance: "BULLISH" | "NEUTRAL" | "BEARISH";
  score: number; // 0 to 100
  confidence: number; // 0.0 to 1.0
  rationaleKo: string;
}

export interface MultiAiConsensus {
  consensusStance: "STRONG_BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG_SELL";
  averageScore: number;
  agreementPct: number;
  divergenceSummaryKo: string;
}

export interface MultiAiAnalysisResult {
  symbol: string;
  asOf: string;
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
  missing: string[];
  consensus: MultiAiConsensus;
  models: AiModelPerspective[];
  orderPlaced: false;
}

export function calculateMultiAiAnalysis(symbol: string, bars: Bar[]): MultiAiAnalysisResult {
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!cleanSymbol) {
    return {
      symbol: cleanSymbol,
      asOf: new Date().toISOString(),
      quality: "UNMEASURED",
      missing: ["SYMBOL_REQUIRED"],
      consensus: {
        consensusStance: "NEUTRAL",
        averageScore: 50,
        agreementPct: 0,
        divergenceSummaryKo: "종목 정보가 누락되었습니다.",
      },
      models: [],
      orderPlaced: false,
    };
  }

  if (!bars || bars.length < 5) {
    return {
      symbol: cleanSymbol,
      asOf: new Date().toISOString(),
      quality: "PARTIAL",
      missing: ["INSUFFICIENT_BARS"],
      consensus: {
        consensusStance: "NEUTRAL",
        averageScore: 50,
        agreementPct: 0,
        divergenceSummaryKo: "시세 데이터가 부족하여 중립으로 평가합니다.",
      },
      models: [],
      orderPlaced: false,
    };
  }

  const indicators = indicatorsFromBars(bars);
  const last = bars[bars.length - 1];
  const rsi = indicators.rsi14 ?? 50;
  const ret5 = indicators.ret5 ?? 0;
  const ret20 = indicators.ret20 ?? 0;
  const maGap = indicators.ma20GapPct ?? 0;

  // 1. GPT-4 스타일: 트렌드 및 추세 추종 모멘텀 균형
  let gptScore = 50 + (ret20 * 1.5) + (rsi > 50 ? (rsi - 50) * 0.4 : (rsi - 50) * 0.4);
  gptScore = Math.min(Math.max(Math.round(gptScore), 5), 95);
  const gptStance = gptScore >= 65 ? "BULLISH" : gptScore <= 35 ? "BEARISH" : "NEUTRAL";
  const gptRationale = gptStance === "BULLISH"
    ? `중기 20일 모멘텀(${ret20.toFixed(1)}%)과 추세가 양호하여 상승 흐름 지속 가능성에 무게를 둡니다.`
    : gptStance === "BEARISH"
    ? `단기 탄력 둔화 및 20일선 이격(${maGap.toFixed(1)}%) 조정 압력으로 방어적 관점을 제시합니다.`
    : `모멘텀 지표가 수렴 구간에 진입하여 박스권 횡보를 예상합니다.`;

  // 2. Claude 3 스타일: 리스크 관리, 과열/과매도 반전, 낙폭 제한
  let claudeScore = 50;
  if (rsi > 70) claudeScore -= 25; // 과열 경계
  else if (rsi < 30) claudeScore += 25; // 과매도 반등 기회
  if (maGap > 10) claudeScore -= 15;
  else if (maGap < -10) claudeScore += 15;
  claudeScore = Math.min(Math.max(Math.round(claudeScore), 10), 90);
  const claudeStance = claudeScore >= 60 ? "BULLISH" : claudeScore <= 40 ? "BEARISH" : "NEUTRAL";
  const claudeRationale = claudeStance === "BULLISH"
    ? `과매도권 진입 및 이격 축소에 따른 하방 경직성을 확보한 진입 기회로 평가합니다.`
    : claudeStance === "BEARISH"
    ? `과열 신호(RSI ${rsi.toFixed(0)}) 및 차익실현 리스크가 높아 변동성 대비 보수적 관점이 필요합니다.`
    : `하방 리스크와 기대 수익률이 균형을 이루는 중립 구간입니다.`;

  // 3. Gemini 1.5 스타일: 단기 수급, 거래량 동반 변동성 돌파
  const volRatio = indicators.volumeRatio ?? 1;
  let geminiScore = 50 + (ret5 * 2) + ((volRatio - 1) * 10);
  geminiScore = Math.min(Math.max(Math.round(geminiScore), 0), 100);
  const geminiStance = geminiScore >= 65 ? "BULLISH" : geminiScore <= 35 ? "BEARISH" : "NEUTRAL";
  const geminiRationale = geminiStance === "BULLISH"
    ? `최근 5일 변동성(${ret5.toFixed(1)}%)과 거래량 활성도로 볼 때 단기 모멘텀 확장이 유효합니다.`
    : geminiStance === "BEARISH"
    ? `수급 거래량 둔화 및 단기 음봉 압박으로 하향 이탈 가능성을 경계합니다.`
    : `거래량과 변동성이 제한되어 단기 방향성 확인이 필요한 시점입니다.`;

  const models: AiModelPerspective[] = [
    {
      modelId: "gpt-4",
      modelName: "GPT-4 (추세·모멘텀)",
      specialty: "중기 추세와 가격 모멘텀의 균형 평가",
      stance: gptStance,
      score: gptScore,
      confidence: 0.82,
      rationaleKo: gptRationale,
    },
    {
      modelId: "claude-3-sonnet",
      modelName: "Claude 3 (리스크 관리)",
      specialty: "과열 억제 및 이격 하방 경직성 분석",
      stance: claudeStance,
      score: claudeScore,
      confidence: 0.85,
      rationaleKo: claudeRationale,
    },
    {
      modelId: "gemini-1-5-pro",
      modelName: "Gemini 1.5 (단기 수급)",
      specialty: "단기 5일 수익률과 거래량 집중도 분석",
      stance: geminiStance,
      score: geminiScore,
      confidence: 0.80,
      rationaleKo: geminiRationale,
    },
  ];

  const avgScore = Math.round((gptScore + claudeScore + geminiScore) / 3);
  const bullishCount = models.filter((m) => m.stance === "BULLISH").length;
  const bearishCount = models.filter((m) => m.stance === "BEARISH").length;
  const maxAgreement = Math.max(bullishCount, bearishCount, models.length - bullishCount - bearishCount);
  const agreementPct = Math.round((maxAgreement / models.length) * 100);

  let consensusStance: MultiAiConsensus["consensusStance"] = "NEUTRAL";
  if (avgScore >= 75 && agreementPct >= 66) consensusStance = "STRONG_BUY";
  else if (avgScore >= 60) consensusStance = "BUY";
  else if (avgScore <= 25 && agreementPct >= 66) consensusStance = "STRONG_SELL";
  else if (avgScore <= 40) consensusStance = "SELL";

  let divergenceSummaryKo = "";
  if (agreementPct === 100) {
    divergenceSummaryKo = `모든 AI 모델이 만장일치로 ${consensusStance} 의견에 도달했습니다.`;
  } else if (bullishCount > 0 && bearishCount > 0) {
    divergenceSummaryKo = "모델 간 의견 불일치: 추세 모델과 리스크 모델의 시각차가 커 신중한 분할 접근이 권장됩니다.";
  } else {
    divergenceSummaryKo = `대다수 모델이 ${consensusStance} 쪽에 동의하며 일치도는 ${agreementPct}% 입니다.`;
  }

  return {
    symbol: cleanSymbol,
    asOf: last?.date || new Date().toISOString(),
    quality: "MEASURED",
    missing: [],
    consensus: {
      consensusStance,
      averageScore: avgScore,
      agreementPct,
      divergenceSummaryKo,
    },
    models,
    orderPlaced: false,
  };
}

export async function multiAiRoute(env: RuntimeEnv, url: URL): Promise<MultiAiAnalysisResult> {
  const symbol = String(url.searchParams.get("symbol") ?? url.searchParams.get("ticker") ?? "").trim().toUpperCase();
  if (!symbol) {
    return calculateMultiAiAnalysis("", []);
  }

  const refresh = url.searchParams.get("refresh") === "1";
  const cacheKey = `analysis:multi-ai:${symbol}`;

  if (!refresh) {
    try {
      const cached = await env.TIS_CACHE.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as MultiAiAnalysisResult;
        return { ...parsed, orderPlaced: false };
      }
    } catch {
      // 캐시 실패 시 재산출 진행
    }
  }

  const loaded = await loadDailyBars(env, symbol, { refresh });
  const result = calculateMultiAiAnalysis(symbol, loaded.bars);

  if (result.quality === "MEASURED") {
    try {
      await env.TIS_CACHE.put(cacheKey, JSON.stringify(result), { expirationTtl: 3600 });
    } catch {
      // 저장 실패는 통과
    }
  }

  return result;
}
