export interface AnalysisSnapshot {
  symbol: string;
  price?: number | null;
  score?: number | null;
  quality?: string | null;
  signal?: string | null;
  indicators?: {
    rsi14?: number | null;
    ma20GapPct?: number | null;
    volumeRatio?: number | null;
    ret1?: number | null;
    ret5?: number | null;
    ret20?: number | null;
  };
  stance?: 'bullish' | 'bearish' | 'neutral' | string | null;
  notes?: string[];
}

export interface ItemDelta {
  symbol: string;
  priceChange: {
    from: number | null;
    to: number | null;
    diff: number | null;
    diffPct: number | null;
  };
  scoreChange: {
    from: number | null;
    to: number | null;
    diff: number | null;
  };
  stanceChange: {
    from: string | null;
    to: string | null;
    changed: boolean;
  };
  signalChange: {
    from: string | null;
    to: string | null;
    changed: boolean;
  };
  indicatorChanges: {
    rsi?: { from: number | null; to: number | null; diff: number | null };
    ma20Gap?: { from: number | null; to: number | null; diff: number | null };
    volumeRatio?: { from: number | null; to: number | null; diff: number | null };
  };
  significantChanges: string[];
}

export interface PortfolioDeltaReport {
  generatedAt: string;
  itemCount: number;
  summary: {
    improvedCount: number;
    deterioratedCount: number;
    unchangedCount: number;
    topGainers: { symbol: string; diffPct: number }[];
    topDecliners: { symbol: string; diffPct: number }[];
    topScoreGains: { symbol: string; diff: number }[];
  };
  items: ItemDelta[];
}

export function calculatePortfolioDelta(
  previous: AnalysisSnapshot[],
  current: AnalysisSnapshot[]
): PortfolioDeltaReport {
  const prevMap = new Map<string, AnalysisSnapshot>();
  for (const item of previous) {
    if (item && item.symbol) {
      prevMap.set(item.symbol.toUpperCase(), item);
    }
  }

  const items: ItemDelta[] = [];
  let improvedCount = 0;
  let deterioratedCount = 0;
  let unchangedCount = 0;

  for (const curr of current) {
    if (!curr || !curr.symbol) continue;
    const sym = curr.symbol.toUpperCase();
    const prev = prevMap.get(sym);

    const fromPrice = prev?.price ?? null;
    const toPrice = curr.price ?? null;
    const priceDiff = fromPrice !== null && toPrice !== null ? Number((toPrice - fromPrice).toFixed(4)) : null;
    const priceDiffPct = fromPrice !== null && toPrice !== null && fromPrice > 0
      ? Number((((toPrice - fromPrice) / fromPrice) * 100).toFixed(2))
      : null;

    const fromScore = prev?.score ?? null;
    const toScore = curr.score ?? null;
    const scoreDiff = fromScore !== null && toScore !== null ? Number((toScore - fromScore).toFixed(2)) : null;

    const fromStance = prev?.stance ?? null;
    const toStance = curr.stance ?? null;
    const stanceChanged = fromStance !== null && toStance !== null && fromStance !== toStance;

    const fromSignal = prev?.signal ?? null;
    const toSignal = curr.signal ?? null;
    const signalChanged = fromSignal !== null && toSignal !== null && fromSignal !== toSignal;

    const significantChanges: string[] = [];

    if (priceDiffPct !== null && Math.abs(priceDiffPct) >= 3) {
      significantChanges.push(`가격 ${priceDiffPct > 0 ? '+' : ''}${priceDiffPct}% 변동`);
    }
    if (scoreDiff !== null && Math.abs(scoreDiff) >= 5) {
      significantChanges.push(`점수 ${scoreDiff > 0 ? '+' : ''}${scoreDiff}점 변동`);
    }
    if (stanceChanged) {
      significantChanges.push(`입장 변화: ${fromStance} -> ${toStance}`);
    }
    if (signalChanged) {
      significantChanges.push(`신호 변화: ${fromSignal} -> ${toSignal}`);
    }

    const prevInd = prev?.indicators ?? {};
    const currInd = curr.indicators ?? {};

    const rsiFrom = prevInd.rsi14 ?? null;
    const rsiTo = currInd.rsi14 ?? null;
    const rsiDiff = rsiFrom !== null && rsiTo !== null ? Number((rsiTo - rsiFrom).toFixed(2)) : null;
    if (rsiTo !== null && rsiTo >= 70 && (rsiFrom === null || rsiFrom < 70)) {
      significantChanges.push('RSI 70 과매수 구간 진입');
    } else if (rsiTo !== null && rsiTo <= 30 && (rsiFrom === null || rsiFrom > 30)) {
      significantChanges.push('RSI 30 과매도 구간 진입');
    }

    const maGapFrom = prevInd.ma20GapPct ?? null;
    const maGapTo = currInd.ma20GapPct ?? null;
    const maGapDiff = maGapFrom !== null && maGapTo !== null ? Number((maGapTo - maGapFrom).toFixed(2)) : null;

    const volFrom = prevInd.volumeRatio ?? null;
    const volTo = currInd.volumeRatio ?? null;
    const volDiff = volFrom !== null && volTo !== null ? Number((volTo - volFrom).toFixed(2)) : null;
    if (volTo !== null && volTo >= 2.0 && (volFrom === null || volFrom < 2.0)) {
      significantChanges.push('거래량 비율 200% 이상 급증');
    }

    if ((scoreDiff !== null && scoreDiff > 0) || (priceDiffPct !== null && priceDiffPct > 0)) {
      improvedCount++;
    } else if ((scoreDiff !== null && scoreDiff < 0) || (priceDiffPct !== null && priceDiffPct < 0)) {
      deterioratedCount++;
    } else {
      unchangedCount++;
    }

    items.push({
      symbol: sym,
      priceChange: {
        from: fromPrice,
        to: toPrice,
        diff: priceDiff,
        diffPct: priceDiffPct,
      },
      scoreChange: {
        from: fromScore,
        to: toScore,
        diff: scoreDiff,
      },
      stanceChange: {
        from: fromStance,
        to: toStance,
        changed: stanceChanged,
      },
      signalChange: {
        from: fromSignal,
        to: toSignal,
        changed: signalChanged,
      },
      indicatorChanges: {
        rsi: { from: rsiFrom, to: rsiTo, diff: rsiDiff },
        ma20Gap: { from: maGapFrom, to: maGapTo, diff: maGapDiff },
        volumeRatio: { from: volFrom, to: volTo, diff: volDiff },
      },
      significantChanges,
    });
  }

  const topGainers = items
    .filter((it) => it.priceChange.diffPct !== null && it.priceChange.diffPct > 0)
    .sort((a, b) => (b.priceChange.diffPct ?? 0) - (a.priceChange.diffPct ?? 0))
    .slice(0, 5)
    .map((it) => ({ symbol: it.symbol, diffPct: it.priceChange.diffPct! }));

  const topDecliners = items
    .filter((it) => it.priceChange.diffPct !== null && it.priceChange.diffPct < 0)
    .sort((a, b) => (a.priceChange.diffPct ?? 0) - (b.priceChange.diffPct ?? 0))
    .slice(0, 5)
    .map((it) => ({ symbol: it.symbol, diffPct: it.priceChange.diffPct! }));

  const topScoreGains = items
    .filter((it) => it.scoreChange.diff !== null && it.scoreChange.diff > 0)
    .sort((a, b) => (b.scoreChange.diff ?? 0) - (a.scoreChange.diff ?? 0))
    .slice(0, 5)
    .map((it) => ({ symbol: it.symbol, diff: it.scoreChange.diff! }));

  return {
    generatedAt: new Date().toISOString(),
    itemCount: items.length,
    summary: {
      improvedCount,
      deterioratedCount,
      unchangedCount,
      topGainers,
      topDecliners,
      topScoreGains,
    },
    items,
  };
}
