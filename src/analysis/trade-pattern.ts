export interface TradeRecord {
  id?: string;
  ticker?: string;
  symbol?: string;
  side?: "buy" | "sell";
  price?: number;
  quantity?: number;
  pnl?: number;
  pnlPercent?: number;
  entryTime?: string;
  exitTime?: string;
  time?: string;
  status?: string;
}

export interface PatternAnalysisResult {
  totalTrades: number;
  winCount: number;
  lossCount: number;
  evenCount: number;
  winRate: number;
  profitFactor: number | null;
  avgGainPercent: number;
  avgLossPercent: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  behaviorFlags: {
    overtradingDetected: boolean;
    revengeTradingRisk: boolean;
    holdingLossesTooLong: boolean;
  };
  recommendations: string[];
}

export function analyzeTradePatterns(trades: TradeRecord[]): PatternAnalysisResult {
  if (!Array.isArray(trades) || trades.length === 0) {
    return {
      totalTrades: 0,
      winCount: 0,
      lossCount: 0,
      evenCount: 0,
      winRate: 0,
      profitFactor: null,
      avgGainPercent: 0,
      avgLossPercent: 0,
      maxConsecutiveWins: 0,
      maxConsecutiveLosses: 0,
      behaviorFlags: {
        overtradingDetected: false,
        revengeTradingRisk: false,
        holdingLossesTooLong: false,
      },
      recommendations: ["거래 기록이 부족하여 패턴 분석을 수행할 수 없습니다."],
    };
  }

  let winCount = 0;
  let lossCount = 0;
  let evenCount = 0;
  let totalGain = 0;
  let totalLoss = 0;
  let gainPercentSum = 0;
  let lossPercentSum = 0;

  let currentWinStreak = 0;
  let maxWinStreak = 0;
  let currentLossStreak = 0;
  let maxLossStreak = 0;

  const dateTradeCounts: Record<string, number> = {};
  let revengeRisk = false;

  const sorted = [...trades].sort((a, b) => {
    const tA = new Date(a.exitTime || a.entryTime || a.time || 0).getTime();
    const tB = new Date(b.exitTime || b.entryTime || b.time || 0).getTime();
    return tA - tB;
  });

  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    const pnl = t.pnl ?? 0;
    const pnlPct = t.pnlPercent ?? 0;

    const dateStr = (t.exitTime || t.entryTime || t.time || "").slice(0, 10);
    if (dateStr) {
      dateTradeCounts[dateStr] = (dateTradeCounts[dateStr] || 0) + 1;
    }

    if (pnl > 0 || pnlPct > 0) {
      winCount++;
      totalGain += pnl;
      gainPercentSum += pnlPct;
      currentWinStreak++;
      maxWinStreak = Math.max(maxWinStreak, currentWinStreak);
      currentLossStreak = 0;
    } else if (pnl < 0 || pnlPct < 0) {
      lossCount++;
      totalLoss += Math.abs(pnl);
      lossPercentSum += Math.abs(pnlPct);
      currentLossStreak++;
      maxLossStreak = Math.max(maxLossStreak, currentLossStreak);
      currentWinStreak = 0;

      if (i + 1 < sorted.length) {
        const nextT = sorted[i + 1];
        const tTime = new Date(t.exitTime || t.entryTime || t.time || 0).getTime();
        const nextTime = new Date(nextT.entryTime || nextT.time || 0).getTime();
        if (tTime > 0 && nextTime > 0 && nextTime - tTime <= 15 * 60 * 1000 && nextTime >= tTime) {
          revengeRisk = true;
        }
      }
    } else {
      evenCount++;
    }
  }

  const totalTrades = sorted.length;
  const winRate = totalTrades > 0 ? Number(((winCount / totalTrades) * 100).toFixed(1)) : 0;
  const profitFactor = totalLoss > 0 ? Number((totalGain / totalLoss).toFixed(2)) : totalGain > 0 ? 999 : null;
  const avgGainPercent = winCount > 0 ? Number((gainPercentSum / winCount).toFixed(2)) : 0;
  const avgLossPercent = lossCount > 0 ? Number((lossPercentSum / lossCount).toFixed(2)) : 0;

  const maxDailyTrades = Math.max(0, ...Object.values(dateTradeCounts));
  const overtradingDetected = maxDailyTrades >= 5;
  const holdingLossesTooLong = avgLossPercent > avgGainPercent * 1.5 && lossCount > 0;

  const recommendations: string[] = [];

  if (winRate >= 60) {
    recommendations.push("우수한 승률을 유지하고 있습니다. 현재 매매 전략 규칙을 계속 준수하세요.");
  } else if (winRate < 40 && totalTrades >= 5) {
    recommendations.push("승률이 낮습니다. 진입 조건(유동성, 추세 확인)을 재검토하세요.");
  }

  if (profitFactor !== null && profitFactor < 1.0) {
    recommendations.push("손익비(Profit Factor)가 1.0 미만입니다. 손절 라인을 타이트하게 잡고 익절 목표를 올려야 합니다.");
  }

  if (overtradingDetected) {
    recommendations.push("하루 5회 이상의 과도한 매매(Overtrading)가 감지되었습니다. 일일 매매 횟수 제한을 권장합니다.");
  }

  if (revengeRisk) {
    recommendations.push("손실 직후 15분 이내 재진입하는 뇌동매매 패턴(Revenge Trading) 위험이 감지되었습니다.");
  }

  if (holdingLossesTooLong) {
    recommendations.push("평균 손실 비율이 평균 수익 비율보다 1.5배 이상 큽니다. 손절을 더 빠르게 실행하세요.");
  }

  if (recommendations.length === 0) {
    recommendations.push("거래 패턴이 안정적입니다. 일관된 리스크 관리를 유지하세요.");
  }

  return {
    totalTrades,
    winCount,
    lossCount,
    evenCount,
    winRate,
    profitFactor,
    avgGainPercent,
    avgLossPercent,
    maxConsecutiveWins: maxWinStreak,
    maxConsecutiveLosses: maxLossStreak,
    behaviorFlags: {
      overtradingDetected,
      revengeTradingRisk: revengeRisk,
      holdingLossesTooLong,
    },
    recommendations,
  };
}
