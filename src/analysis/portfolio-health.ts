export interface PortfolioHoldingInput {
  symbol: string;
  weight?: number;
  sector?: string;
  assetClass?: string;
  beta?: number;
}

export interface PortfolioHealthResult {
  score: number;
  grade: "EXCELLENT" | "GOOD" | "FAIR" | "POOR";
  components: {
    diversificationScore: number;
    concentrationRiskScore: number;
    assetAllocationScore: number;
  };
  metrics: {
    totalHoldings: number;
    effectiveN: number;
    maxWeightPct: number;
    top3WeightPct: number;
    sectorCount: number;
    assetClassCount: number;
  };
  recommendations: string[];
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
}

export function calculatePortfolioHealth(holdings: PortfolioHoldingInput[]): PortfolioHealthResult {
  if (!holdings || holdings.length === 0) {
    return {
      score: 0,
      grade: "POOR",
      components: {
        diversificationScore: 0,
        concentrationRiskScore: 0,
        assetAllocationScore: 0,
      },
      metrics: {
        totalHoldings: 0,
        effectiveN: 0,
        maxWeightPct: 0,
        top3WeightPct: 0,
        sectorCount: 0,
        assetClassCount: 0,
      },
      recommendations: ["포트폴리오에 보유 종목을 추가하세요."],
      quality: "UNMEASURED",
    };
  }

  const validHoldings = holdings.filter((h) => h && typeof h.symbol === "string" && h.symbol.trim().length > 0);
  if (validHoldings.length === 0) {
    return {
      score: 0,
      grade: "POOR",
      components: {
        diversificationScore: 0,
        concentrationRiskScore: 0,
        assetAllocationScore: 0,
      },
      metrics: {
        totalHoldings: 0,
        effectiveN: 0,
        maxWeightPct: 0,
        top3WeightPct: 0,
        sectorCount: 0,
        assetClassCount: 0,
      },
      recommendations: ["유효한 종목 심볼이 포함된 자산을 입력하세요."],
      quality: "UNMEASURED",
    };
  }

  const rawWeights = validHoldings.map((h) => (typeof h.weight === "number" && h.weight > 0 ? h.weight : 0));
  const rawSum = rawWeights.reduce((a, b) => a + b, 0);

  const normalizedWeights: number[] = rawSum > 0
    ? rawWeights.map((w) => w / rawSum)
    : validHoldings.map(() => 1 / validHoldings.length);

  const n = validHoldings.length;
  const hhi = normalizedWeights.reduce((acc, w) => acc + w * w, 0);
  const effectiveN = hhi > 0 ? Math.round((1 / hhi) * 100) / 100 : 1;

  const sortedWeights = [...normalizedWeights].sort((a, b) => b - a);
  const maxWeightPct = Math.round(sortedWeights[0] * 10000) / 100;
  const top3WeightPct = Math.round(sortedWeights.slice(0, 3).reduce((a, b) => a + b, 0) * 10000) / 100;

  const effNScore = Math.min(100, Math.max(10, Math.round((effectiveN / 8) * 100)));
  const countScore = Math.min(100, Math.max(10, Math.round((n / 10) * 100)));
  const diversificationScore = Math.round(effNScore * 0.7 + countScore * 0.3);

  let concentrationRiskScore = 100;
  if (maxWeightPct > 15) {
    concentrationRiskScore -= Math.min(60, (maxWeightPct - 15) * 1.5);
  }
  if (top3WeightPct > 50) {
    concentrationRiskScore -= Math.min(40, (top3WeightPct - 50) * 1.0);
  }
  concentrationRiskScore = Math.max(0, Math.min(100, Math.round(concentrationRiskScore)));

  const sectors = new Set(validHoldings.map((h) => h.sector?.trim()).filter(Boolean));
  const assetClasses = new Set(validHoldings.map((h) => h.assetClass?.trim()).filter(Boolean));
  const sectorCount = sectors.size;
  const assetClassCount = assetClasses.size;

  let assetAllocationScore = 50;
  const hasMeta = sectorCount > 0 || assetClassCount > 0;
  if (hasMeta) {
    const sScore = Math.min(50, sectorCount * 12.5);
    const aScore = Math.min(50, assetClassCount * 25);
    assetAllocationScore = Math.round(sScore + aScore);
  }

  const score = Math.round(
    diversificationScore * 0.4 +
    concentrationRiskScore * 0.4 +
    assetAllocationScore * 0.2
  );

  let grade: PortfolioHealthResult["grade"] = "POOR";
  if (score >= 80) grade = "EXCELLENT";
  else if (score >= 65) grade = "GOOD";
  else if (score >= 50) grade = "FAIR";

  const recommendations: string[] = [];
  if (n < 4) {
    recommendations.push("보유 종목 수가 적습니다. 분산 효과를 위해 5개 이상의 종목 구성을 권장합니다.");
  }
  if (maxWeightPct >= 35) {
    recommendations.push(`단일 종목 최대 비중이 ${maxWeightPct}%로 높습니다. 25% 이하로 조절하는 것을 권장합니다.`);
  }
  if (top3WeightPct >= 70 && n >= 4) {
    recommendations.push(`상위 3개 종목 비중 합이 ${top3WeightPct}%로 편중되어 있습니다.`);
  }
  if (assetClassCount <= 1 && n >= 3) {
    recommendations.push("단일 자산군에 집중되어 있습니다. 주식 외 채권/현금/원자재 등 대체 자산 배분을 고려하세요.");
  }
  if (recommendations.length === 0) {
    recommendations.push("포트폴리오 분산 및 집중도 지표가 균형 잡혀 있습니다.");
  }

  return {
    score,
    grade,
    components: {
      diversificationScore,
      concentrationRiskScore,
      assetAllocationScore,
    },
    metrics: {
      totalHoldings: n,
      effectiveN,
      maxWeightPct,
      top3WeightPct,
      sectorCount,
      assetClassCount,
    },
    recommendations,
    quality: hasMeta ? "MEASURED" : "PARTIAL",
  };
}
