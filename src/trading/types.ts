import type { Quality } from "../number.js";
import type { Market } from "./hours.js";

export type OrderSide = "buy" | "sell";
export type OrderType = "limit" | "market";

export type BrokerOrder = {
  market: Market;
  symbol: string;
  side: OrderSide;
  quantity: number;
  orderType: OrderType;
  price: number | null;
  exchange: string;
};

export type BrokerOrderResult = {
  orderId: string | null;
  accepted: boolean;
  returnCode: string | null;
  returnMessage: string | null;
};

export type BrokerCancel = {
  market: Market;
  symbol: string;
  orderId: string;
  quantity: number | null;
  exchange: string;
};

export type BalanceSnapshot = {
  quality: Quality;
  currency: "KRW" | "USD";
  portfolioValue: number | null;
  positions: { symbol: string; marketValue: number | null }[];
  missing: string[];
};

export type PnlSnapshot = {
  quality: Quality;
  currency: "KRW" | "USD";
  realizedPnl: number | null;
  missing: string[];
};

export type FillSnapshot = {
  quality: Quality;
  fills: { symbol: string; orderId: string | null; quantity: number | null; price: number | null; side: string | null }[];
  missing: string[];
};

export interface Broker {
  placeOrder(order: BrokerOrder): Promise<BrokerOrderResult>;
  cancelOrder(order: BrokerCancel): Promise<BrokerOrderResult>;
  getBalance(market: Market): Promise<BalanceSnapshot>;
  getDailyPnl(market: Market): Promise<PnlSnapshot>;
  getFills(market: Market, symbol?: string): Promise<FillSnapshot>;
}

export class BrokerRejected extends Error {
  constructor(
    readonly returnCode: string | null,
    message: string,
  ) {
    super(message);
  }
}

export class BrokerUncertain extends Error {
  constructor(message: string) {
    super(message);
  }
}
