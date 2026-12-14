import { type Bar } from "./bars.js";

export interface ExtremaPoint {
  index: number;
  date: string;
  price: number;
  type: "peak" | "trough";
}

export interface DetectedPattern {
  name: string;
  patternType: "reversal" | "continuation";
  direction: "bullish" | "bearish" | "neutral";
  confidence: number; // 0 ~ 100
  startIndex: number;
  endIndex: number;
  startDate: string;
  endDate: string;
  keyLevels: {
    support: number | null;
    resistance: number | null;
    neckline: number | null;
    targetPrice: number | null;
  };
  description: string;
}

export interface ChartPatternAnalysisResult {
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
  missing: string[];
  patterns: DetectedPattern[];
  primaryPattern: DetectedPattern | null;
  extrema: ExtremaPoint[];
  summary: {
    dominantBias: "bullish" | "bearish" | "neutral";
    confidence: number | null;
    patternCount: number;
  };
}

/**
 * 윈도우 기반 로컬 고점(Peak) 및 저점(Trough) 식별
 */
export function findExtrema(bars: Bar[], windowSize: number = 3): ExtremaPoint[] {
  if (bars.length < windowSize * 2 + 1) return [];
  const rawExtrema: ExtremaPoint[] = [];

  for (let i = windowSize; i < bars.length - windowSize; i++) {
    const currentHigh = bars[i].high;
    const currentLow = bars[i].low;
    let isPeak = true;
    let isTrough = true;

    for (let w = 1; w <= windowSize; w++) {
      if (bars[i - w].high > currentHigh || bars[i + w].high > currentHigh) {
        isPeak = false;
      }
      if (bars[i - w].low < currentLow || bars[i + w].low < currentLow) {
        isTrough = false;
      }
    }

    if (isPeak) {
      rawExtrema.push({ index: i, date: bars[i].date, price: currentHigh, type: "peak" });
    }
    if (isTrough) {
      rawExtrema.push({ index: i, date: bars[i].date, price: currentLow, type: "trough" });
    }
  }

  // 날짜/인덱스 순 정렬 후 동일 유형 연속 시 더 극단적인 값 유지
  rawExtrema.sort((a, b) => a.index - b.index);
  const cleanExtrema: ExtremaPoint[] = [];
  for (const pt of rawExtrema) {
    if (cleanExtrema.length === 0) {
      cleanExtrema.push(pt);
      continue;
    }
    const prev = cleanExtrema[cleanExtrema.length - 1];
    if (prev.type === pt.type) {
      if (pt.type === "peak" && pt.price > prev.price) {
        cleanExtrema[cleanExtrema.length - 1] = pt;
      } else if (pt.type === "trough" && pt.price < prev.price) {
        cleanExtrema[cleanExtrema.length - 1] = pt;
      }
    } else {
      cleanExtrema.push(pt);
    }
  }

  return cleanExtrema;
}

/**
 * 가격 차트 패턴 분석 메인 엔진
 */
export function analyzeChartPatterns(bars: Bar[]): ChartPatternAnalysisResult {
  if (!Array.isArray(bars) || bars.length === 0) {
    return {
      quality: "UNMEASURED",
      missing: ["BARS_REQUIRED"],
      patterns: [],
      primaryPattern: null,
      extrema: [],
      summary: { dominantBias: "neutral", confidence: null, patternCount: 0 },
    };
  }

  if (bars.length < 20) {
    return {
      quality: "PARTIAL",
      missing: ["INSUFFICIENT_BARS_FOR_PATTERNS"],
      patterns: [],
      primaryPattern: null,
      extrema: [],
      summary: { dominantBias: "neutral", confidence: null, patternCount: 0 },
    };
  }

  const extrema = findExtrema(bars, 3);
  const patterns: DetectedPattern[] = [];

  // 최근 극점들을 기반으로 대표적인 패턴 스캔
  const peaks = extrema.filter((e) => e.type === "peak");
  const troughs = extrema.filter((e) => e.type === "trough");

  // 1. Double Bottom (이중 바닥, 강세 반전)
  if (troughs.length >= 2) {
    const t1 = troughs[troughs.length - 2];
    const t2 = troughs[troughs.length - 1];
    // t1과 t2 사이에 존재하는 peak 탐색
    const midPeaks = peaks.filter((p) => p.index > t1.index && p.index < t2.index);
    if (midPeaks.length > 0) {
      const pMid = midPeaks[midPeaks.length - 1];
      const diffPct = Math.abs(t1.price - t2.price) / Math.min(t1.price, t2.price);
      const troughToPeakPct = (pMid.price - Math.min(t1.price, t2.price)) / Math.min(t1.price, t2.price);

      if (diffPct <= 0.04 && troughToPeakPct >= 0.02) {
        const targetPrice = pMid.price + (pMid.price - Math.min(t1.price, t2.price));
        const confidence = Math.round(Math.max(50, 85 - diffPct * 500));
        patterns.push({
          name: "Double Bottom",
          patternType: "reversal",
          direction: "bullish",
          confidence,
          startIndex: t1.index,
          endIndex: t2.index,
          startDate: t1.date,
          endDate: t2.date,
          keyLevels: {
            support: Math.min(t1.price, t2.price),
            resistance: pMid.price,
            neckline: pMid.price,
            targetPrice,
          },
          description: `저점 1(${t1.price.toFixed(1)})과 저점 2(${t2.price.toFixed(1)})가 유사한 이중 바닥 패턴 형성. 넥라인(${pMid.price.toFixed(1)}) 돌파 시 목표가 ${targetPrice.toFixed(1)} 기대.`,
        });
      }
    }
  }

  // 2. Double Top (이중 천장, 약세 반전)
  if (peaks.length >= 2) {
    const p1 = peaks[peaks.length - 2];
    const p2 = peaks[peaks.length - 1];
    const midTroughs = troughs.filter((t) => t.index > p1.index && t.index < p2.index);
    if (midTroughs.length > 0) {
      const tMid = midTroughs[midTroughs.length - 1];
      const diffPct = Math.abs(p1.price - p2.price) / Math.min(p1.price, p2.price);
      const peakToTroughPct = (Math.max(p1.price, p2.price) - tMid.price) / tMid.price;

      if (diffPct <= 0.04 && peakToTroughPct >= 0.02) {
        const targetPrice = Math.max(0, tMid.price - (Math.max(p1.price, p2.price) - tMid.price));
        const confidence = Math.round(Math.max(50, 85 - diffPct * 500));
        patterns.push({
          name: "Double Top",
          patternType: "reversal",
          direction: "bearish",
          confidence,
          startIndex: p1.index,
          endIndex: p2.index,
          startDate: p1.date,
          endDate: p2.date,
          keyLevels: {
            support: tMid.price,
            resistance: Math.max(p1.price, p2.price),
            neckline: tMid.price,
            targetPrice,
          },
          description: `고점 1(${p1.price.toFixed(1)})과 고점 2(${p2.price.toFixed(1)})가 유사한 이중 천장 패턴 형성. 넥라인(${tMid.price.toFixed(1)}) 하향 이탈 주의.`,
        });
      }
    }
  }

  // 3. Head and Shoulders (헤드앤숄더, 약세 반전)
  if (peaks.length >= 3 && troughs.length >= 2) {
    const p1 = peaks[peaks.length - 3]; // Left shoulder
    const p2 = peaks[peaks.length - 2]; // Head
    const p3 = peaks[peaks.length - 1]; // Right shoulder

    if (p2.price > p1.price && p2.price > p3.price) {
      const shoulderDiffPct = Math.abs(p1.price - p3.price) / Math.min(p1.price, p3.price);
      if (shoulderDiffPct <= 0.08) {
        const midTroughs = troughs.filter((t) => t.index > p1.index && t.index < p3.index);
        const neckline = midTroughs.length ? midTroughs.reduce((acc, cur) => acc + cur.price, 0) / midTroughs.length : p1.price * 0.95;
        const headHeight = p2.price - neckline;
        const targetPrice = Math.max(0, neckline - headHeight);
        const confidence = Math.round(Math.max(55, 88 - shoulderDiffPct * 300));

        patterns.push({
          name: "Head and Shoulders",
          patternType: "reversal",
          direction: "bearish",
          confidence,
          startIndex: p1.index,
          endIndex: p3.index,
          startDate: p1.date,
          endDate: p3.date,
          keyLevels: {
            support: neckline,
            resistance: p2.price,
            neckline,
            targetPrice,
          },
          description: `좌측 어깨(${p1.price.toFixed(1)}), 머리(${p2.price.toFixed(1)}), 우측 어깨(${p3.price.toFixed(1)}) 구조의 헤드앤숄더 패턴. 넥라인(${neckline.toFixed(1)}) 이탈 시 하락 압력 가중.`,
        });
      }
    }
  }

  // 4. Inverse Head and Shoulders (역헤드앤숄더, 강세 반전)
  if (troughs.length >= 3 && peaks.length >= 2) {
    const t1 = troughs[troughs.length - 3]; // Left shoulder
    const t2 = troughs[troughs.length - 2]; // Head
    const t3 = troughs[troughs.length - 1]; // Right shoulder

    if (t2.price < t1.price && t2.price < t3.price) {
      const shoulderDiffPct = Math.abs(t1.price - t3.price) / Math.min(t1.price, t3.price);
      if (shoulderDiffPct <= 0.08) {
        const midPeaks = peaks.filter((p) => p.index > t1.index && p.index < t3.index);
        const neckline = midPeaks.length ? midPeaks.reduce((acc, cur) => acc + cur.price, 0) / midPeaks.length : t1.price * 1.05;
        const headDepth = neckline - t2.price;
        const targetPrice = neckline + headDepth;
        const confidence = Math.round(Math.max(55, 88 - shoulderDiffPct * 300));

        patterns.push({
          name: "Inverse Head and Shoulders",
          patternType: "reversal",
          direction: "bullish",
          confidence,
          startIndex: t1.index,
          endIndex: t3.index,
          startDate: t1.date,
          endDate: t3.date,
          keyLevels: {
            support: t2.price,
            resistance: neckline,
            neckline,
            targetPrice,
          },
          description: `좌측 어깨(${t1.price.toFixed(1)}), 머리(${t2.price.toFixed(1)}), 우측 어깨(${t3.price.toFixed(1)}) 구조의 역헤드앤숄더. 넥라인(${neckline.toFixed(1)}) 상방 돌파 시 상승 전환 기대.`,
        });
      }
    }
  }

  // 5. Triangle (수렴 삼각 패턴)
  if (peaks.length >= 2 && troughs.length >= 2) {
    const lastP = peaks[peaks.length - 1];
    const prevP = peaks[peaks.length - 2];
    const lastT = troughs[troughs.length - 1];
    const prevT = troughs[troughs.length - 2];

    const peakSlope = (lastP.price - prevP.price) / (lastP.index - prevP.index || 1);
    const troughSlope = (lastT.price - prevT.price) / (lastT.index - prevT.index || 1);

    if (peakSlope < 0 && troughSlope > 0) {
      // 대칭 삼각형 (Symmetrical Triangle)
      patterns.push({
        name: "Symmetrical Triangle",
        patternType: "continuation",
        direction: "neutral",
        confidence: 65,
        startIndex: Math.min(prevP.index, prevT.index),
        endIndex: Math.max(lastP.index, lastT.index),
        startDate: prevP.index < prevT.index ? prevP.date : prevT.date,
        endDate: lastP.index > lastT.index ? lastP.date : lastT.date,
        keyLevels: {
          support: lastT.price,
          resistance: lastP.price,
          neckline: null,
          targetPrice: null,
        },
        description: `고점 하락과 저점 상승이 교차하는 대칭 삼각 수렴 구간. 상·하방 이탈 방향 확인 필요.`,
      });
    } else if (Math.abs(peakSlope) < 0.05 && troughSlope > 0) {
      // 상승 삼각형 (Ascending Triangle)
      patterns.push({
        name: "Ascending Triangle",
        patternType: "continuation",
        direction: "bullish",
        confidence: 72,
        startIndex: Math.min(prevP.index, prevT.index),
        endIndex: Math.max(lastP.index, lastT.index),
        startDate: prevP.index < prevT.index ? prevP.date : prevT.date,
        endDate: lastP.index > lastT.index ? lastP.date : lastT.date,
        keyLevels: {
          support: lastT.price,
          resistance: (lastP.price + prevP.price) / 2,
          neckline: (lastP.price + prevP.price) / 2,
          targetPrice: lastP.price + (lastP.price - prevT.price),
        },
        description: `수평 저항선과 상승하는 저점 추세선이 만나는 상승 삼각 수렴. 상향 돌파 가능성 우세.`,
      });
    }
  }

  // 우선순위 정렬 (신뢰도 높은 순)
  patterns.sort((a, b) => b.confidence - a.confidence);
  const primaryPattern = patterns[0] ?? null;

  let dominantBias: "bullish" | "bearish" | "neutral" = "neutral";
  let avgConfidence: number | null = null;

  if (patterns.length > 0) {
    let bullishScore = 0;
    let bearishScore = 0;
    let totalConf = 0;
    for (const p of patterns) {
      totalConf += p.confidence;
      if (p.direction === "bullish") bullishScore += p.confidence;
      if (p.direction === "bearish") bearishScore += p.confidence;
    }
    avgConfidence = Math.round(totalConf / patterns.length);
    if (bullishScore > bearishScore * 1.2) dominantBias = "bullish";
    else if (bearishScore > bullishScore * 1.2) dominantBias = "bearish";
    else dominantBias = "neutral";
  }

  return {
    quality: "MEASURED",
    missing: [],
    patterns,
    primaryPattern,
    extrema: extrema.slice(-15), // 최근 극점 15개
    summary: {
      dominantBias,
      confidence: avgConfidence,
      patternCount: patterns.length,
    },
  };
}
