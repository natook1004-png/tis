import type { Bar } from "./bars.js";

export interface ForecastAlert {
  type: "CRASH_WARNING" | "HIGH_VOLATILITY" | "BULLISH_BREAKOUT" | "NEUTRAL_STAGNATION";
  severity: "INFO" | "WARNING" | "CRITICAL";
  messageKo: string;
}

export interface ForecastResult {
  symbol: string;
  horizonDays: number;
  trend: "BULLISH" | "NEUTRAL" | "BEARISH";
  confidence: number;
  predictedReturnPct: number;
  volatilityScore: number;
  alerts: ForecastAlert[];
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
}

export function predictMarketTrend(symbol: string, bars: Bar[], horizonDays = 5): ForecastResult {
  if (!bars || bars.length < 10) {
    return {
      symbol: symbol.toUpperCase(),
      horizonDays,
      trend: "NEUTRAL",
      confidence: 0,
      predictedReturnPct: 0,
      volatilityScore: 0,
      alerts: [],
      quality: "UNMEASURED",
    };
  }

  const recent = bars.slice(-30);
  const closes = recent.map((b) => b.close);
  const n = closes.length;
  const currentPrice = closes[n - 1];
  const firstPrice = closes[0];
  const overallPct = ((currentPrice - firstPrice) / firstPrice) * 100;

  const sma5 = closes.slice(-5).reduce((a, b) => a + b, 0) / 5;
  const sma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;

  const returns: number[] = [];
  for (let i = 1; i < n; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }
  const meanReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + Math.pow(r - meanReturn, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  const volatilityScore = Math.min(Math.round(stdDev * 100 * 10) / 10, 100);

  const maRatio = (sma5 - sma20) / sma20;
  const predictedReturnPct = Math.round((maRatio * 0.5 + meanReturn * horizonDays) * 100 * 100) / 100;

  let trend: "BULLISH" | "NEUTRAL" | "BEARISH" = "NEUTRAL";
  if (predictedReturnPct > 1.5) trend = "BULLISH";
  else if (predictedReturnPct < -1.5) trend = "BEARISH";

  const confidence = Math.min(Math.max(Math.round((Math.abs(overallPct) + 50) * 0.8), 30), 95);

  const alerts: ForecastAlert[] = [];
  if (predictedReturnPct < -3.0 || maRatio < -0.05) {
    alerts.push({
      type: "CRASH_WARNING",
      severity: "CRITICAL",
      messageKo: `${symbol} 단기 급락 위험 감지 (예상 변동: ${predictedReturnPct}%)`,
    });
  } else if (volatilityScore > 3.0) {
    alerts.push({
      type: "HIGH_VOLATILITY",
      severity: "WARNING",
      messageKo: `${symbol} 높은 변동성 주의 (일변동성: ${volatilityScore}%)`,
    });
  } else if (predictedReturnPct > 3.0) {
    alerts.push({
      type: "BULLISH_BREAKOUT",
      severity: "INFO",
      messageKo: `${symbol} 단기 상승 모멘텀 포착 (예상 수익률: +${predictedReturnPct}%)`,
    });
  }

  return {
    symbol: symbol.toUpperCase(),
    horizonDays,
    trend,
    confidence,
    predictedReturnPct,
    volatilityScore,
    alerts,
    quality: "MEASURED",
  };
}
