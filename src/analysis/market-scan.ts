import type { Bar } from "./bars.js";
import { indicatorsFromBars } from "./surge.js";

export type ScanPreset = "volume_surge" | "oversold_rsi" | "golden_cross" | "strong_momentum";

export interface ScanResultItem {
  symbol: string;
  matched: boolean;
  score: number;
  reason: string;
  indicators: {
    rsi14: number | null;
    volumeRatio: number | null;
    ret1: number | null;
    ret5: number | null;
    ret20: number | null;
    ma20GapPct: number | null;
  };
}

export function evaluateMarketScanItem(symbol: string, bars: Bar[], preset: ScanPreset): ScanResultItem {
  if (!bars || bars.length < 5) {
    return {
      symbol,
      matched: false,
      score: 0,
      reason: "데이터 부족 (최소 5개 봉 필요)",
      indicators: {
        rsi14: null,
        volumeRatio: null,
        ret1: null,
        ret5: null,
        ret20: null,
        ma20GapPct: null,
      },
    };
  }

  const ind = indicatorsFromBars(bars);
  const rsi = ind.rsi14;
  const vr = ind.volumeRatio;
  const ret1 = ind.ret1;
  const ret5 = ind.ret5;
  const ret20 = ind.ret20;
  const ma20Gap = ind.ma20GapPct;

  let matched = false;
  let score = 0;
  let reason = "조건 미부합";

  switch (preset) {
    case "volume_surge": {
      if (vr !== null && vr >= 2.0) {
        matched = true;
        score = Math.min(100, Math.round(vr * 30));
        reason = `거래량 급증 (전일 대비 ${vr.toFixed(2)}배)`;
      } else if (vr !== null) {
        reason = `거래량 보통 (전일 대비 ${vr.toFixed(2)}배)`;
      }
      break;
    }
    case "oversold_rsi": {
      if (rsi !== null && rsi <= 35) {
        matched = true;
        score = Math.min(100, Math.round((35 - rsi) * 2.5 + 50));
        reason = `과매도 구간 (RSI 14 = ${rsi.toFixed(1)})`;
      } else if (rsi !== null) {
        reason = `중립/과매수 (RSI 14 = ${rsi.toFixed(1)})`;
      }
      break;
    }
    case "golden_cross": {
      if (ma20Gap !== null && ma20Gap > 0 && ret5 !== null && ret5 > 0) {
        matched = true;
        score = Math.min(100, Math.round(50 + ma20Gap * 4 + ret5 * 3));
        reason = `20일선 상회 (+${ma20Gap.toFixed(1)}%) 및 5일 상승세 (+${ret5.toFixed(1)}%)`;
      } else if (ma20Gap !== null) {
        reason = `20일선 이격도 ${ma20Gap.toFixed(1)}%`;
      }
      break;
    }
    case "strong_momentum": {
      if (ret5 !== null && ret5 >= 5.0 && ret20 !== null && ret20 >= 10.0) {
        matched = true;
        score = Math.min(100, Math.round(50 + ret5 * 2 + ret20));
        reason = `강한 모멘텀 (5일 +${ret5.toFixed(1)}%, 20일 +${ret20.toFixed(1)}%)`;
      } else if (ret5 !== null && ret20 !== null) {
        reason = `모멘텀 완만 (5일 ${ret5.toFixed(1)}%, 20일 ${ret20.toFixed(1)}%)`;
      }
      break;
    }
  }

  return {
    symbol,
    matched,
    score,
    reason,
    indicators: {
      rsi14: rsi,
      volumeRatio: vr,
      ret1,
      ret5,
      ret20,
      ma20GapPct: ma20Gap,
    },
  };
}
