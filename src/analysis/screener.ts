// P0-1 F-Score + 기술 신호 후보 순위 (Gemini 묶음 tis_p0_analysis.mjs 이관, 2026-11-26).
// 계산만 한다. 주문 경로 없음(orderPlaced: false).
// F-Score가 MEASURED가 아니면 0으로 메우지 않고 제외한다.
import { round } from "../number.js";

export type ScreenerCandidate = {
  symbol: string;
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED" | string;
  fScore: number | null;
  rsi: number | null;
  aboveSma20?: boolean | null;
};

export type ScreenerExcludeReason =
  | "FSCORE_NOT_MEASURED"
  | "FSCORE_OUT_OF_RANGE"
  | "FSCORE_BELOW_THRESHOLD"
  | "RSI_MISSING"
  | "RSI_OUT_OF_RANGE";

export type ScreenerOptions = { minFScore?: number; rsiMin?: number; rsiMax?: number };

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function rankScreenerCandidates(candidates: readonly ScreenerCandidate[], options: ScreenerOptions = {}) {
  const minFScore = finite(options.minFScore) ? options.minFScore : 7;
  const rsiMin = finite(options.rsiMin) ? options.rsiMin : 35;
  const rsiMax = finite(options.rsiMax) ? options.rsiMax : 70;
  const qualified: { symbol: string; fScore: number; rsi: number; aboveSma20: boolean; compositeScore: number }[] = [];
  const excluded: { symbol: string; reason: ScreenerExcludeReason }[] = [];

  for (const item of Array.isArray(candidates) ? candidates : []) {
    const symbol = String(item?.symbol ?? "").trim().toUpperCase();
    if (!symbol) continue;
    if (item.quality !== "MEASURED" || !finite(item.fScore)) { excluded.push({ symbol, reason: "FSCORE_NOT_MEASURED" }); continue; }
    if (item.fScore < 0 || item.fScore > 9 || !Number.isInteger(item.fScore)) { excluded.push({ symbol, reason: "FSCORE_OUT_OF_RANGE" }); continue; }
    if (item.fScore < minFScore) { excluded.push({ symbol, reason: "FSCORE_BELOW_THRESHOLD" }); continue; }
    if (!finite(item.rsi)) { excluded.push({ symbol, reason: "RSI_MISSING" }); continue; }
    if (item.rsi < rsiMin || item.rsi > rsiMax) { excluded.push({ symbol, reason: "RSI_OUT_OF_RANGE" }); continue; }

    const trendBonus = item.aboveSma20 ? 15 : 0;
    // RSI가 52에 가까울수록(과열·과매도 아님) 최대 20점
    const rsiCenterScore = Math.max(0, 20 - Math.abs(52 - item.rsi));
    qualified.push({
      symbol,
      fScore: item.fScore,
      rsi: round(item.rsi),
      aboveSma20: Boolean(item.aboveSma20),
      compositeScore: round(item.fScore * 10 + trendBonus + rsiCenterScore),
    });
  }
  qualified.sort((a, b) => b.compositeScore - a.compositeScore || a.symbol.localeCompare(b.symbol));
  return {
    definition: "compositeScore = F-Score×10 + (20일선 위 15) + max(0, 20−|52−RSI|). F-Score 7 이상·RSI 35~70만 후보.",
    orderPlaced: false as const,
    noTrade: true as const,
    qualified,
    excluded,
  };
}
