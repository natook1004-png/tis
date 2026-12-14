export interface AnalysisSnapshotItem {
  symbol: string;
  price?: number | null;
  score?: number | null;
  signal?: string | null;
  indicators?: {
    rsi14?: number | null;
    ma20GapPct?: number | null;
    volumeRatio?: number | null;
    [key: string]: number | null | undefined;
  };
}

export interface ItemDelta {
  symbol: string;
  priceChange: {
    current: number | null;
    previous: number | null;
    change: number | null;
    changePct: number | null;
  };
  scoreChange: {
    current: number | null;
    previous: number | null;
    diff: number | null;
  };
  signalChange: {
    current: string | null;
    previous: string | null;
    changed: boolean;
  };
  indicatorChanges: Record<string, {
    current: number | null;
    previous: number | null;
    diff: number | null;
  }>;
  highlights: string[];
}

export interface PortfolioDeltaReport {
  generatedAt: string;
  itemCount: number;
  changedCount: number;
  items: ItemDelta[];
  summaryHighlights: string[];
  orderPlaced: false;
}

export function computeDeltaReport(
  current: AnalysisSnapshotItem[],
  previous: AnalysisSnapshotItem[]
): PortfolioDeltaReport {
  const prevMap = new Map<string, AnalysisSnapshotItem>();
  for (const item of previous) {
    if (item && item.symbol) {
      prevMap.set(item.symbol.toUpperCase(), item);
    }
  }

  const items: ItemDelta[] = [];
  const summaryHighlights: string[] = [];
  let changedCount = 0;

  for (const curr of current) {
    if (!curr || !curr.symbol) continue;
    const sym = curr.symbol.toUpperCase();
    const prev = prevMap.get(sym);

    const currPrice = typeof curr.price === "number" && Number.isFinite(curr.price) ? curr.price : null;
    const prevPrice = prev && typeof prev.price === "number" && Number.isFinite(prev.price) ? prev.price : null;
    const priceDiff = currPrice !== null && prevPrice !== null ? Number((currPrice - prevPrice).toFixed(4)) : null;
    const priceChangePct = currPrice !== null && prevPrice !== null && prevPrice !== 0
      ? Number((((currPrice - prevPrice) / prevPrice) * 100).toFixed(2))
      : null;

    const currScore = typeof curr.score === "number" && Number.isFinite(curr.score) ? curr.score : null;
    const prevScore = prev && typeof prev.score === "number" && Number.isFinite(prev.score) ? prev.score : null;
    const scoreDiff = currScore !== null && prevScore !== null ? Number((currScore - prevScore).toFixed(2)) : null;

    const currSignal = typeof curr.signal === "string" ? curr.signal : null;
    const prevSignal = prev && typeof prev.signal === "string" ? prev.signal : null;
    const signalChanged = currSignal !== prevSignal;

    const indicatorChanges: Record<string, { current: number | null; previous: number | null; diff: number | null }> = {};
    const currInd = curr.indicators ?? {};
    const prevInd = prev?.indicators ?? {};
    const indKeys = Array.from(new Set([...Object.keys(currInd), ...Object.keys(prevInd)]));

    for (const key of indKeys) {
      const cVal = typeof currInd[key] === "number" && Number.isFinite(currInd[key]) ? currInd[key]! : null;
      const pVal = typeof prevInd[key] === "number" && Number.isFinite(prevInd[key]) ? prevInd[key]! : null;
      const diff = cVal !== null && pVal !== null ? Number((cVal - pVal).toFixed(2)) : null;
      indicatorChanges[key] = { current: cVal, previous: pVal, diff };
    }

    const highlights: string[] = [];
    if (priceChangePct !== null && Math.abs(priceChangePct) >= 2) {
      highlights.push(`가격 ${priceChangePct > 0 ? "+" : ""}${priceChangePct}% 변동`);
    }
    if (scoreDiff !== null && Math.abs(scoreDiff) >= 5) {
      highlights.push(`점수 ${scoreDiff > 0 ? "+" : ""}${scoreDiff}점 변동`);
    }
    if (signalChanged && (currSignal || prevSignal)) {
      highlights.push(`신호 전환: ${prevSignal ?? "없음"} -> ${currSignal ?? "없음"}`);
    }
    if (indicatorChanges.rsi14?.diff && Math.abs(indicatorChanges.rsi14.diff) >= 10) {
      highlights.push(`RSI14 ${indicatorChanges.rsi14.diff > 0 ? "+" : ""}${indicatorChanges.rsi14.diff}`);
    }

    if (highlights.length > 0 || signalChanged || (scoreDiff !== null && scoreDiff !== 0)) {
      changedCount++;
    }

    items.push({
      symbol: sym,
      priceChange: {
        current: currPrice,
        previous: prevPrice,
        change: priceDiff,
        changePct: priceChangePct,
      },
      scoreChange: {
        current: currScore,
        previous: prevScore,
        diff: scoreDiff,
      },
      signalChange: {
        current: currSignal,
        previous: prevSignal,
        changed: signalChanged,
      },
      indicatorChanges,
      highlights,
    });
  }

  if (changedCount > 0) {
    summaryHighlights.push(`전체 ${items.length}개 종목 중 ${changedCount}개 종목에서 변화가 감지되었습니다.`);
  } else {
    summaryHighlights.push("이전 분석 대비 유의미한 변화가 없습니다.");
  }

  return {
    generatedAt: new Date().toISOString(),
    itemCount: items.length,
    changedCount,
    items,
    summaryHighlights,
    orderPlaced: false,
  };
}
