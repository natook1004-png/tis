// P0-2 모의매매 성과 요약 (Gemini 묶음 이관, 2026-11-26). 계산만 한다.
// 거래가 없으면 승률·손익비는 0이 아니라 null(측정 안 됨).
import { round } from "../number.js";

export type ClosedTrade = { pnl: number | null; time?: string | null };

export function summarizePaperPerformance(trades: readonly ClosedTrade[]) {
  const list = (Array.isArray(trades) ? trades : []).filter((t) => typeof t?.pnl === "number" && Number.isFinite(t.pnl)) as { pnl: number }[];
  if (list.length === 0) {
    return { orderPlaced: false as const, tradeCount: 0, winRatePct: null, profitFactor: null, totalPnl: 0, maxDrawdown: 0 };
  }
  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const t of list) {
    if (t.pnl > 0) { wins += 1; grossProfit += t.pnl; }
    else if (t.pnl < 0) grossLoss += -t.pnl;
    equity += t.pnl;
    if (equity > peak) peak = equity;
    if (peak - equity > maxDrawdown) maxDrawdown = peak - equity;
  }
  return {
    orderPlaced: false as const,
    tradeCount: list.length,
    winRatePct: round((wins / list.length) * 100),
    // 손실 거래가 없으면 손익비는 무한대라 숫자로 쓰지 않는다
    profitFactor: grossLoss > 0 ? round(grossProfit / grossLoss) : null,
    totalPnl: round(equity),
    maxDrawdown: round(maxDrawdown),
  };
}
