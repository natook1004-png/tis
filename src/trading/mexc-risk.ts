import type { Quality } from "../number.js";
import type { OrderSide } from "./types.js";

export type MarginMode = "isolated" | "cross";
export type ExchangeStatus = "TRADING" | "MAINTENANCE" | "HALTED" | "UNKNOWN";

export type CryptoRiskLimits = {
  maxOrderUsd: number;
  maxDailyBuyUsd: number;
  maxDailyLossUsd: number;
  maxOrdersPerDay: number;
  maxLeverage: number;
  requireIsolatedMargin: boolean;
  minLiquidationDistancePct: number;
  maxTickerAgeMs: number;
  allowlist: string[];
};

export type CryptoOrderRiskInput = {
  symbol: string;
  side: OrderSide;
  price: number | null;
  quantity: number;
  leverage: number;
  marginMode: MarginMode;
  liquidationPrice: number | null;
  stepSize: number;
  tickSize: number;
  exchangeStatus: ExchangeStatus;
  tickerTimestampMs: number | null;
  nowMs: number;
  dailyBuyUsd: number;
  ordersToday: number;
  pnlQuality: Quality;
  realizedPnlUsd: number | null;
  limits: CryptoRiskLimits;
};

export type CryptoRiskDecision = {
  allowed: boolean;
  halt: boolean;
  reasons: string[];
  notionalUsd: number | null;
};

function isAlignedToStep(value: number, step: number): boolean {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return false;
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6;
}

export function assessCryptoOrder(input: CryptoOrderRiskInput): CryptoRiskDecision {
  const reasons: string[] = [];
  let halt = false;

  if (input.exchangeStatus !== "TRADING") {
    reasons.push(`EXCHANGE_${input.exchangeStatus}`);
  }

  if (
    input.tickerTimestampMs === null ||
    !Number.isFinite(input.tickerTimestampMs) ||
    input.nowMs - input.tickerTimestampMs > input.limits.maxTickerAgeMs
  ) {
    reasons.push("STALE_OR_MISSING_TICKER");
  }

  const normalizedSymbol = input.symbol.trim().toUpperCase();
  if (!input.limits.allowlist.map((s) => s.trim().toUpperCase()).includes(normalizedSymbol)) {
    reasons.push("ALLOWLIST");
  }

  const validPrice = input.price !== null && Number.isFinite(input.price) && input.price > 0;
  const validQty = Number.isFinite(input.quantity) && input.quantity > 0;
  const notionalUsd = validPrice && validQty ? (input.price as number) * input.quantity : null;

  if (notionalUsd === null || !Number.isFinite(notionalUsd) || notionalUsd <= 0) {
    reasons.push("NOTIONAL_UNMEASURED");
  } else if (notionalUsd > input.limits.maxOrderUsd) {
    reasons.push("MAX_ORDER_AMOUNT");
  }

  if (!validQty || !isAlignedToStep(input.quantity, input.stepSize)) {
    reasons.push("STEP_SIZE_MISMATCH");
  }

  if (input.price !== null && (!validPrice || !isAlignedToStep(input.price, input.tickSize))) {
    reasons.push("TICK_SIZE_MISMATCH");
  }

  if (!Number.isFinite(input.leverage) || input.leverage < 1 || input.leverage > input.limits.maxLeverage) {
    reasons.push("MAX_LEVERAGE_EXCEEDED");
  }

  if (input.limits.requireIsolatedMargin && input.marginMode !== "isolated") {
    reasons.push("ISOLATED_MARGIN_REQUIRED");
  }

  if (input.leverage > 1) {
    if (
      input.liquidationPrice === null ||
      !Number.isFinite(input.liquidationPrice) ||
      !validPrice
    ) {
      reasons.push("LIQUIDATION_UNMEASURED");
    } else {
      const distancePct =
        (Math.abs((input.price as number) - input.liquidationPrice) / (input.price as number)) * 100;
      if (distancePct < input.limits.minLiquidationDistancePct) {
        reasons.push("LIQUIDATION_BUFFER_TOO_THIN");
      }
    }
  }

  if (input.ordersToday >= input.limits.maxOrdersPerDay) {
    reasons.push("MAX_ORDERS_PER_DAY");
  }

  if (input.pnlQuality !== "MEASURED" || input.realizedPnlUsd === null || !Number.isFinite(input.realizedPnlUsd)) {
    if (input.side === "buy") {
      reasons.push("DAILY_LOSS_UNMEASURED");
    }
  } else if (input.realizedPnlUsd <= -input.limits.maxDailyLossUsd) {
    halt = true;
    reasons.push("DAILY_LOSS_HALT");
  }

  if (input.side === "buy" && notionalUsd !== null) {
    if (input.dailyBuyUsd + notionalUsd > input.limits.maxDailyBuyUsd) {
      reasons.push("MAX_DAILY_BUY");
    }
  }

  return {
    allowed: reasons.length === 0,
    halt,
    reasons,
    notionalUsd,
  };
}
