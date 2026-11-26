// P0-3 주문 전 수량·청산 여유 계산 (Gemini 묶음 이관, 2026-11-26). 읽기 전용 계산기.
// 청산가는 격리 마진 단순 근사(수수료·자금조달료 제외)다. 거래소 실제 청산가와 다를 수 있다.
import { round } from "../number.js";

export type PositionRiskInput = {
  side?: "LONG" | "SHORT" | string;
  entryPrice: number;
  stopPrice: number;
  equity: number;
  riskPct?: number;
  leverage?: number;
  maintenanceMarginRate?: number;
};

const fail = (error: string) => ({ ok: false as const, error, orderPlaced: false as const });

export function calculatePositionRisk(input: PositionRiskInput) {
  const side = String(input.side ?? "LONG").toUpperCase();
  const { entryPrice, stopPrice, equity } = input;
  const riskPct = input.riskPct ?? 1;
  const leverage = input.leverage ?? 1;
  const mmr = input.maintenanceMarginRate ?? 0.005;
  if (side !== "LONG" && side !== "SHORT") return fail("SIDE_MUST_BE_LONG_OR_SHORT");
  if (![entryPrice, stopPrice, equity, riskPct, leverage, mmr].every((v) => typeof v === "number" && Number.isFinite(v))) return fail("INVALID_NUMERIC_INPUT");
  if (entryPrice <= 0 || stopPrice <= 0 || equity <= 0 || riskPct <= 0 || leverage <= 0) return fail("INPUTS_MUST_BE_POSITIVE");
  if (riskPct > 100) return fail("RISK_PCT_OVER_100");
  if (mmr < 0 || mmr >= 1) return fail("MAINTENANCE_MARGIN_RATE_INVALID");
  const stopDistance = Math.abs(entryPrice - stopPrice);
  if (stopDistance === 0) return fail("STOP_EQUALS_ENTRY");
  if (side === "LONG" && stopPrice >= entryPrice) return fail("LONG_STOP_MUST_BE_BELOW_ENTRY");
  if (side === "SHORT" && stopPrice <= entryPrice) return fail("SHORT_STOP_MUST_BE_ABOVE_ENTRY");

  const maxRiskAmount = equity * (riskPct / 100);
  const quantity = maxRiskAmount / stopDistance;
  const notionalValue = quantity * entryPrice;
  const requiredMargin = notionalValue / leverage;
  const liqPrice = side === "LONG"
    ? entryPrice * (1 - 1 / leverage + mmr)
    : entryPrice * (1 + 1 / leverage - mmr);
  const liquidation = Math.max(0, liqPrice);
  const liqBufferPct = (Math.abs(entryPrice - liquidation) / entryPrice) * 100;
  // 손절가가 청산가보다 바깥이면 손절 전에 청산될 수 있다
  const stopBeyondLiquidation = side === "LONG" ? stopPrice <= liquidation : stopPrice >= liquidation;
  const warnings: string[] = [];
  if (stopBeyondLiquidation) warnings.push("STOP_BEYOND_LIQUIDATION");
  if (requiredMargin > equity) warnings.push("MARGIN_EXCEEDS_EQUITY");

  return {
    ok: true as const,
    orderPlaced: false as const,
    side,
    maxRiskAmount: round(maxRiskAmount),
    quantity: round(quantity, 4),
    notionalValue: round(notionalValue),
    requiredMargin: round(requiredMargin),
    estimatedLiquidationPrice: round(liquidation),
    liquidationBufferPct: round(liqBufferPct),
    warnings,
    note: "청산가는 격리 마진 단순 근사(수수료 제외)",
  };
}
