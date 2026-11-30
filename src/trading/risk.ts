import type { Quality } from "../number.js";

export type RiskLimits = {
  maxOrderKrw: number;
  maxOrderUsd: number;
  maxDailyBuyKrw: number;
  maxDailyBuyUsd: number;
  maxPositionPct: number;
  maxDailyLossKrw: number;
  maxDailyLossUsd: number;
  maxOrdersPerDay: number;
  allowlist: string[];
};

export type RiskInput = {
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number | null;
  currency: "KRW" | "USD";
  limits: RiskLimits;
  dailyBuy: number;
  ordersToday: number;
  portfolioValue: number | null;
  positionValue: number | null;
  portfolioQuality: Quality;
  realizedPnl: number | null;
  pnlQuality: Quality;
};

export type RiskDecision = {
  allowed: boolean;
  reasons: string[];
  notional: number | null;
  halt: boolean;
  positionPctAfter: number | null;
};

export function assessOrder(input: RiskInput): RiskDecision {
  const reasons: string[] = [];
  // Fail-closed(2026-11-30 감사): 계산에 쓰는 숫자 중 하나라도 NaN·Infinity 면 비교가 모두 false 가 되어 한도를 지나칠 수 있다 → 막는다.
  const numbers: Array<number | null> = [input.quantity, input.price, input.dailyBuy, input.ordersToday, input.portfolioValue, input.positionValue, input.realizedPnl,
    input.limits.maxOrderKrw, input.limits.maxOrderUsd, input.limits.maxDailyBuyKrw, input.limits.maxDailyBuyUsd, input.limits.maxPositionPct,
    input.limits.maxDailyLossKrw, input.limits.maxDailyLossUsd, input.limits.maxOrdersPerDay];
  if (numbers.some((n) => n !== null && !Number.isFinite(n))) reasons.push("NON_FINITE_INPUT");
  const notional = input.price !== null && input.price > 0 && input.quantity > 0 ? input.price * input.quantity : null;
  if (notional === null) reasons.push("NOTIONAL_UNMEASURED");
  if (!input.limits.allowlist.includes(input.symbol)) reasons.push("ALLOWLIST");
  const maxOrder = input.currency === "KRW" ? input.limits.maxOrderKrw : input.limits.maxOrderUsd;
  const maxDaily = input.currency === "KRW" ? input.limits.maxDailyBuyKrw : input.limits.maxDailyBuyUsd;
  const maxLoss = input.currency === "KRW" ? input.limits.maxDailyLossKrw : input.limits.maxDailyLossUsd;
  if (notional !== null && notional > maxOrder) reasons.push("MAX_ORDER_AMOUNT");
  if (input.ordersToday >= input.limits.maxOrdersPerDay) reasons.push("MAX_ORDERS_PER_DAY");
  let halt = false;
  if (input.pnlQuality !== "MEASURED" || input.realizedPnl === null) {
    if (input.side === "buy") reasons.push("DAILY_LOSS_UNMEASURED");
  } else if (input.realizedPnl <= -maxLoss) {
    halt = true;
    reasons.push("DAILY_LOSS_HALT");
  }
  let positionPctAfter: number | null = null;
  if (input.side === "buy") {
    if (notional !== null && input.dailyBuy + notional > maxDaily) reasons.push("MAX_DAILY_BUY");
    if (input.portfolioQuality !== "MEASURED" || input.portfolioValue === null || input.portfolioValue <= 0 || input.positionValue === null) {
      reasons.push("POSITION_UNMEASURED");
    } else if (notional !== null) {
      positionPctAfter = ((input.positionValue + notional) / input.portfolioValue) * 100;
      if (positionPctAfter > input.limits.maxPositionPct) reasons.push("MAX_POSITION_PCT");
    }
  }
  return { allowed: reasons.length === 0, reasons, notional, halt, positionPctAfter };
}
