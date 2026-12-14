import type { Bar } from "./bars.js";

export interface PatternDetection {
  name: string;
  type: "BULLISH" | "BEARISH" | "NEUTRAL";
  confidence: number; // 0 ~ 100
  status: "FORMING" | "CONFIRMED";
  neckline?: number;
  targetPrice?: number;
  stopLoss?: number;
  descriptionKo: string;
}

export interface ChartPatternAnalysisResult {
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
  missing: string[];
  patterns: PatternDetection[];
  summary: {
    primaryPattern: string | null;
    bias: "BULLISH" | "BEARISH" | "NEUTRAL";
    confidence: number;
    supportLevels: number[];
    resistanceLevels: number[];
    explanationKo: string;
  };
}

interface PivotPoint {
  index: number;
  date: string;
  price: number;
  type: "HIGH" | "LOW";
}

/**
 * 캔들 배열에서 고점/저점 피벗을 식별합니다.
 */
function findPivots(bars: Bar[], windowSize = 2): PivotPoint[] {
  const pivots: PivotPoint[] = [];
  for (let i = windowSize; i < bars.length - windowSize; i++) {
    const current = bars[i];
    let isHigh = true;
    let isLow = true;

    for (let j = i - windowSize; j <= i + windowSize; j++) {
      if (j === i) continue;
      if (bars[j].high >= current.high) isHigh = false;
      if (bars[j].low <= current.low) isLow = false;
    }

    if (isHigh) {
      pivots.push({ index: i, date: current.date, price: current.high, type: "HIGH" });
    } else if (isLow) {
      pivots.push({ index: i, date: current.date, price: current.low, type: "LOW" });
    }
  }
  return pivots;
}

/**
 * 군집화된 지지/저항 레벨을 도출합니다.
 */
function calculateKeyLevels(bars: Bar[], pivots: PivotPoint[]): { support: number[]; resistance: number[] } {
  if (!bars.length) return { support: [], resistance: [] };
  const lastClose = bars[bars.length - 1].close;
  const highs = pivots.filter((p) => p.type === "HIGH").map((p) => p.price);
  const lows = pivots.filter((p) => p.type === "LOW").map((p) => p.price);

  const cluster = (values: number[], tolerance = 0.02): number[] => {
    const sorted = [...values].sort((a, b) => a - b);
    const levels: number[] = [];
    for (const val of sorted) {
      const existing = levels.find((l) => Math.abs(l - val) / l <= tolerance);
      if (!existing) {
        levels.push(Number(val.toFixed(2)));
      }
    }
    return levels;
  };

  const resistance = cluster(highs)
    .filter((lvl) => lvl >= lastClose)
    .slice(0, 3);
  const support = cluster(lows)
    .filter((lvl) => lvl <= lastClose)
    .reverse()
    .slice(0, 3);

  return { support, resistance };
}

/**
 * 차트 봉 데이터를 기반으로 주요 가격 패턴(Double Bottom, Double Top, H&S, Bull Flag 등)을 탐지합니다.
 */
export function detectChartPatterns(bars: Bar[]): ChartPatternAnalysisResult {
  if (!bars || bars.length < 15) {
    return {
      quality: "UNMEASURED",
      missing: ["INSUFFICIENT_BARS_FOR_PATTERNS"],
      patterns: [],
      summary: {
        primaryPattern: null,
        bias: "NEUTRAL",
        confidence: 0,
        supportLevels: [],
        resistanceLevels: [],
        explanationKo: "차트 패턴 분석을 위한 봉 데이터(최소 15봉)가 부족합니다.",
      },
    };
  }

  const pivots = findPivots(bars, 2);
  const patterns: PatternDetection[] = [];
  const lastBar = bars[bars.length - 1];
  const currentPrice = lastBar.close;
  const { support, resistance } = calculateKeyLevels(bars, pivots);

  const swingLows = pivots.filter((p) => p.type === "LOW");
  const swingHighs = pivots.filter((p) => p.type === "HIGH");

  // 1. Double Bottom (쌍바닥) 탐지
  if (swingLows.length >= 2) {
    const low2 = swingLows[swingLows.length - 1];
    const low1 = swingLows[swingLows.length - 2];
    const diffPct = Math.abs(low1.price - low2.price) / low1.price;
    
    // 두 저점이 3% 이내 오차로 비슷하고 최근 40봉 이내 발생
    if (diffPct <= 0.035 && low2.index > low1.index && bars.length - low2.index <= 20) {
      const midHighs = swingHighs.filter((h) => h.index > low1.index && h.index < low2.index);
      const neckline = midHighs.length ? Math.max(...midHighs.map((h) => h.price)) : (low1.price + low2.price) * 0.53;
      const confirmed = currentPrice >= neckline * 0.99;
      const height = neckline - Math.min(low1.price, low2.price);

      patterns.push({
        name: "DOUBLE_BOTTOM",
        type: "BULLISH",
        confidence: Math.round(confirmed ? 85 - diffPct * 300 : 70 - diffPct * 300),
        status: confirmed ? "CONFIRMED" : "FORMING",
        neckline: Number(neckline.toFixed(2)),
        targetPrice: Number((neckline + height).toFixed(2)),
        stopLoss: Number((Math.min(low1.price, low2.price) * 0.985).toFixed(2)),
        descriptionKo: `이중 바닥(쌍바닥) 패턴 탐지. 넥라인(${neckline.toFixed(2)}) ${confirmed ? "돌파 확인" : "형성 중"}`,
      });
    }
  }

  // 2. Double Top (쌍봉) 탐지
  if (swingHighs.length >= 2) {
    const high2 = swingHighs[swingHighs.length - 1];
    const high1 = swingHighs[swingHighs.length - 2];
    const diffPct = Math.abs(high1.price - high2.price) / high1.price;

    if (diffPct <= 0.035 && high2.index > high1.index && bars.length - high2.index <= 20) {
      const midLows = swingLows.filter((l) => l.index > high1.index && l.index < high2.index);
      const neckline = midLows.length ? Math.min(...midLows.map((l) => l.price)) : (high1.price + high2.price) * 0.47;
      const confirmed = currentPrice <= neckline * 1.01;
      const height = Math.max(high1.price, high2.price) - neckline;

      patterns.push({
        name: "DOUBLE_TOP",
        type: "BEARISH",
        confidence: Math.round(confirmed ? 85 - diffPct * 300 : 70 - diffPct * 300),
        status: confirmed ? "CONFIRMED" : "FORMING",
        neckline: Number(neckline.toFixed(2)),
        targetPrice: Number((neckline - height).toFixed(2)),
        stopLoss: Number((Math.max(high1.price, high2.price) * 1.015).toFixed(2)),
        descriptionKo: `이중 천장(쌍봉) 패턴 탐지. 지지선(${neckline.toFixed(2)}) ${confirmed ? "하향 이탈" : "형성 중"}`,
      });
    }
  }

  // 3. Head and Shoulders (헤드앤숄더)
  if (swingHighs.length >= 3) {
    const right = swingHighs[swingHighs.length - 1];
    const head = swingHighs[swingHighs.length - 2];
    const left = swingHighs[swingHighs.length - 3];

    if (head.price > left.price * 1.015 && head.price > right.price * 1.015) {
      const shoulderDiff = Math.abs(left.price - right.price) / left.price;
      if (shoulderDiff <= 0.05) {
        const relevantLows = swingLows.filter((l) => l.index >= left.index && l.index <= right.index);
        const neckline = relevantLows.length ? relevantLows.reduce((acc, l) => acc + l.price, 0) / relevantLows.length : left.price * 0.95;
        const confirmed = currentPrice < neckline;

        patterns.push({
          name: "HEAD_AND_SHOULDERS",
          type: "BEARISH",
          confidence: Math.round(confirmed ? 88 : 72),
          status: confirmed ? "CONFIRMED" : "FORMING",
          neckline: Number(neckline.toFixed(2)),
          targetPrice: Number((neckline - (head.price - neckline)).toFixed(2)),
          stopLoss: Number((right.price * 1.02).toFixed(2)),
          descriptionKo: `헤드앤숄더 천장 패턴 형성. 넥라인: ${neckline.toFixed(2)}`,
        });
      }
    }
  }

  // 4. Bull Flag (강세 깃발형 패턴)
  const recentBars = bars.slice(-15);
  if (recentBars.length >= 10) {
    const poleStart = recentBars[0].close;
    const polePeak = Math.max(...recentBars.slice(0, 6).map((b) => b.high));
    const polePct = (polePeak - poleStart) / poleStart;

    // 전반부 급등 (+6% 이상) 후 후반부 완만한 횡보/조정
    if (polePct >= 0.06) {
      const flagLows = recentBars.slice(6).map((b) => b.low);
      const flagHighs = recentBars.slice(6).map((b) => b.high);
      const minFlagLow = Math.min(...flagLows);
      const maxFlagHigh = Math.max(...flagHighs);
      const pullbackPct = (polePeak - minFlagLow) / polePeak;

      if (pullbackPct > 0.01 && pullbackPct <= 0.07 && currentPrice >= maxFlagHigh * 0.985) {
        patterns.push({
          name: "BULL_FLAG",
          type: "BULLISH",
          confidence: 76,
          status: currentPrice >= maxFlagHigh ? "CONFIRMED" : "FORMING",
          neckline: Number(maxFlagHigh.toFixed(2)),
          targetPrice: Number((maxFlagHigh + (polePeak - poleStart)).toFixed(2)),
          stopLoss: Number((minFlagLow * 0.98).toFixed(2)),
          descriptionKo: `급등 후 깃발형 조정 구간(Bull Flag). 상단 돌파 시 2차 랠리 가능성`,
        });
      }
    }
  }

  // 요약 및 바이어스 산출
  let primaryPattern: string | null = null;
  let bias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  let maxConfidence = 0;

  for (const pat of patterns) {
    if (pat.confidence > maxConfidence) {
      maxConfidence = pat.confidence;
      primaryPattern = pat.name;
      bias = pat.type;
    }
  }

  let explanationKo = "식별 가능한 뚜렷한 주요 차트 패턴이 감지되지 않았습니다. 지지·저항 수준을 참고하십시오.";
  if (primaryPattern) {
    const main = patterns.find((p) => p.name === primaryPattern);
    explanationKo = `${main?.descriptionKo ?? ""} (신뢰도 ${maxConfidence}%, 성향: ${bias})`;
  }

  return {
    quality: patterns.length > 0 ? "MEASURED" : "PARTIAL",
    missing: [],
    patterns,
    summary: {
      primaryPattern,
      bias,
      confidence: maxConfidence,
      supportLevels: support,
      resistanceLevels: resistance,
      explanationKo,
    },
  };
}
