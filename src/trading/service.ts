import { flag, positiveNumber, symbolList, type RuntimeEnv } from "../env.js";
import { executionState } from "./mode.js";
import { marketOfSymbol, sessionStatus, type Market } from "./hours.js";
import { assessOrder, type RiskLimits } from "./risk.js";
import { clearHalt, readCounter, readHalt, readIdempotency, withLock, writeAudit, writeCounter, writeHalt, writeIdempotency } from "./store.js";
import { orderJournalInput, recordJournalEntrySafely } from "../journal/store.js";
import { recordPaperTradeSafely, type PaperTradeStatus } from "../paper/ledger.js";
import { BrokerRejected, BrokerUncertain, type Broker, type BrokerOrderResult, type OrderSide, type OrderType } from "./types.js";

export type OrderRequest = {
  market?: Market;
  symbol: string;
  side: OrderSide;
  quantity: number;
  orderType: OrderType;
  price: number | null;
  exchange?: string;
  idempotencyKey?: string;
  allowClosedMarket?: boolean;
  strategy?: string;
  signalId?: string;
  whySummaryKo?: string;
};

export function riskLimits(env: RuntimeEnv): RiskLimits {
  return {
    maxOrderKrw: positiveNumber(env.RISK_MAX_ORDER_KRW, 1_000_000),
    maxOrderUsd: positiveNumber(env.RISK_MAX_ORDER_USD, 1_000),
    maxDailyBuyKrw: positiveNumber(env.RISK_MAX_DAILY_BUY_KRW, 3_000_000),
    maxDailyBuyUsd: positiveNumber(env.RISK_MAX_DAILY_BUY_USD, 3_000),
    maxPositionPct: positiveNumber(env.RISK_MAX_POSITION_PCT, 10),
    maxDailyLossKrw: positiveNumber(env.RISK_MAX_DAILY_LOSS_KRW, 500_000),
    maxDailyLossUsd: positiveNumber(env.RISK_MAX_DAILY_LOSS_USD, 500),
    maxOrdersPerDay: positiveNumber(env.RISK_MAX_ORDERS_PER_DAY, 5),
    allowlist: symbolList(env.TICKER_ALLOWLIST),
  };
}

export async function submitOrder(env: RuntimeEnv, broker: Broker, request: OrderRequest, now = new Date()) {
  const halt = await readHalt(env);
  const execution = executionState(env, halt);
  const market = request.market ?? marketOfSymbol(request.symbol);
  const session = sessionStatus(market, now);
  const currency = market === "KR" ? "KRW" : "USD";
  const base = { ...execution, market, session, symbol: request.symbol, side: request.side, orderPlaced: false as boolean };
  const remember = (status: "intent" | "filled" | "blocked" | "rejected" | "uncertain", orderId: string | null) => {
    if (execution.tradingMode !== "paper" && execution.tradingMode !== "live") return Promise.resolve();
    return recordJournalEntrySafely(env, orderJournalInput({
      ticker: request.symbol,
      side: request.side,
      quantity: request.quantity,
      price: request.price,
      time: now.toISOString(),
      mode: execution.tradingMode,
      status,
      signalId: request.signalId ?? null,
      whySummaryKo: request.whySummaryKo ?? null,
      strategy: request.strategy ?? null,
      orderId,
      fillPrice: null,
      fillQuantity: null,
      fillTime: null,
    }));
  };
  // 모의 모드일 때만 KV 원장에 남긴다. 실거래·꺼짐은 바로 반환하고 원장을 쓰지 않는다. 실패해도 주문 결과는 바꾸지 않는다.
  const notePaper = (status: PaperTradeStatus, orderId: string | null, reason: string | null) => {
    if (execution.tradingMode !== "paper") return Promise.resolve();
    const strategy = request.strategy?.trim() || "";
    const why = request.whySummaryKo?.trim() || "";
    const signal = request.signalId?.trim() || strategy || null;
    const intent = why || strategy || null;
    const detail = reason?.trim() || "";
    const closed = status === "filled" || status === "sent";
    return recordPaperTradeSafely(env, {
      timestamp: now.toISOString(),
      symbol: request.symbol,
      market,
      side: request.side,
      qty: request.quantity,
      price: request.price,
      reason: closed ? intent : detail || intent,
      signal,
      status,
      orderId,
    });
  };
  if (!execution.tradeExecution) {
    await writeAudit(env, auditFrom(request, execution.tradingMode, execution.tradeExecution, "blocked", [execution.blockReason ?? "BLOCKED"], null, null, currency));
    await remember("blocked", null);
    await notePaper("blocked", null, execution.blockReason ?? "BLOCKED");
    return { ...base, status: "blocked", reasons: [execution.blockReason ?? "BLOCKED"] };
  }
  if (!session.open && !request.allowClosedMarket) {
    await writeAudit(env, auditFrom(request, execution.tradingMode, execution.tradeExecution, "blocked", [session.reason], null, null, currency));
    await remember("blocked", null);
    await notePaper("blocked", null, session.reason);
    return { ...base, status: "blocked", reasons: [session.reason] };
  }
  if (session.quality === "UNMEASURED" && !request.allowClosedMarket) {
    await writeAudit(env, auditFrom(request, execution.tradingMode, execution.tradeExecution, "blocked", [session.reason], null, null, currency));
    await remember("blocked", null);
    await notePaper("blocked", null, session.reason);
    return { ...base, status: "blocked", reasons: [session.reason] };
  }
  // 코인은 모의매매만 지원한다(실거래 MEXC 연결 없음 — 소유자 결정·검토 뒤 별도 작업). 실거래 모드의 코인 주문은 막는다.
  if (market === "CRYPTO" && execution.tradingMode !== "paper") {
    await writeAudit(env, auditFrom(request, execution.tradingMode, execution.tradeExecution, "blocked", ["CRYPTO_PAPER_ONLY"], null, null, currency));
    await remember("blocked", null);
    await notePaper("blocked", null, "CRYPTO_PAPER_ONLY");
    return { ...base, status: "blocked", reasons: ["CRYPTO_PAPER_ONLY"] };
  }
  if (market !== "CRYPTO" && (!env.KIWOOM_APPKEY || !env.KIWOOM_SECRETKEY || !env.KIWOOM_ACCOUNT_NO)) {
    await remember("blocked", null);
    await notePaper("blocked", null, "BROKER_SECRETS_MISSING");
    return { ...base, status: "blocked", reasons: ["BROKER_SECRETS_MISSING"] };
  }
  const idempotencyKey = request.idempotencyKey ?? `manual:${crypto.randomUUID()}`;
  return withLock(env, "orders", async () => {
    const existing = await readIdempotency(env, idempotencyKey);
    if (existing) {
      const duplicateReason = `IDEMPOTENT_${existing.status.toUpperCase()}`;
      await notePaper("duplicate", existing.orderId, duplicateReason);
      return { ...base, status: "duplicate", reasons: [duplicateReason], orderId: existing.orderId };
    }
    const [balance, pnl] = await Promise.all([broker.getBalance(market), broker.getDailyPnl(market)]);
    const position = balance.positions.find((item) => item.symbol === request.symbol);
    const decision = assessOrder({
      symbol: request.symbol,
      side: request.side,
      quantity: request.quantity,
      price: request.price,
      currency,
      limits: riskLimits(env),
      dailyBuy: await readCounter(env, counterKey(session.sessionDate, currency, "buy")),
      ordersToday: await readCounter(env, counterKey(session.sessionDate, currency, "orders")),
      portfolioValue: balance.portfolioValue,
      positionValue: position ? position.marketValue : balance.quality === "MEASURED" ? 0 : null,
      portfolioQuality: balance.quality,
      realizedPnl: pnl.realizedPnl,
      pnlQuality: pnl.quality,
    });
    if (decision.halt) await writeHalt(env, "DAILY_LOSS_HALT");
    if (!decision.allowed) {
      await writeIdempotency(env, idempotencyKey, { status: "rejected", orderId: null, at: new Date().toISOString() });
      await writeAudit(env, auditFrom(request, execution.tradingMode, execution.tradeExecution, "rejected", decision.reasons, decision.notional, null, currency));
      await remember("rejected", null);
      await notePaper("rejected", null, decision.reasons.join(","));
      return { ...base, status: "rejected", reasons: decision.reasons, notional: decision.notional, halted: decision.halt || execution.halted };
    }
    await writeIdempotency(env, idempotencyKey, { status: "pending", orderId: null, at: new Date().toISOString() });
    const buyKey = counterKey(session.sessionDate, currency, "buy");
    const orderKey = counterKey(session.sessionDate, currency, "orders");
    const previousBuy = await readCounter(env, buyKey);
    const previousOrders = await readCounter(env, orderKey);
    if (request.side === "buy" && decision.notional !== null) await writeCounter(env, buyKey, previousBuy + decision.notional);
    await writeCounter(env, orderKey, previousOrders + 1);
    try {
      const placed = await broker.placeOrder({
        market,
        symbol: request.symbol,
        side: request.side,
        quantity: request.quantity,
        orderType: request.orderType,
        price: request.price,
        exchange: request.exchange ?? (market === "CRYPTO" ? "MEXC" : market === "KR" ? "KRX" : env.STRATEGY_US_EXCHANGE || "NASDAQ"),
      });
      await writeIdempotency(env, idempotencyKey, { status: "sent", orderId: placed.orderId, at: new Date().toISOString() });
      await writeAudit(env, auditFrom(request, execution.tradingMode, true, "sent", [], decision.notional, placed.orderId, currency));
      await remember("intent", placed.orderId);
      await notePaper(paperFillStatus(market, placed), placed.orderId, placed.accepted ? null : (placed.returnCode ?? placed.returnMessage));
      return { ...base, status: "sent", reasons: [], orderId: placed.orderId, notional: decision.notional, orderPlaced: true, tradeExecution: true };
    } catch (error) {
      if (error instanceof BrokerRejected) {
        if (request.side === "buy" && decision.notional !== null) await writeCounter(env, buyKey, previousBuy);
        await writeCounter(env, orderKey, previousOrders);
        await writeIdempotency(env, idempotencyKey, { status: "rejected", orderId: null, at: new Date().toISOString() });
        await writeAudit(env, auditFrom(request, execution.tradingMode, true, "rejected", [error.message], decision.notional, null, currency));
        await remember("rejected", null);
        await notePaper("rejected", null, error.message);
        return { ...base, status: "rejected", reasons: [error.message], notional: decision.notional };
      }
      const message = error instanceof BrokerUncertain ? error.message : "ORDER_UNCERTAIN";
      await writeIdempotency(env, idempotencyKey, { status: "uncertain", orderId: null, at: new Date().toISOString() });
      await writeAudit(env, auditFrom(request, execution.tradingMode, true, "uncertain", [message], decision.notional, null, currency));
      await remember("uncertain", null);
      await notePaper("uncertain", null, message);
      return { ...base, status: "uncertain", reasons: [message], notional: decision.notional };
    }
  });
}

export async function setKillSwitch(env: RuntimeEnv, halted: boolean, reason: string) {
  if (halted) await writeHalt(env, reason || "MANUAL_HALT");
  else await clearHalt(env);
  const state = executionState(env, await readHalt(env));
  await writeAudit(env, {
    kind: halted ? "halt" : "resume",
    symbol: null,
    side: null,
    quantity: null,
    notional: null,
    currency: null,
    decision: halted ? "halted" : "resumed",
    reasons: [reason],
    orderId: null,
    tradingMode: state.tradingMode,
    tradeExecution: state.tradeExecution,
  });
  return state;
}

function paperFillStatus(market: OrderRequest["market"], placed: BrokerOrderResult): PaperTradeStatus {
  if (!placed.accepted) return "rejected";
  // 코인 모의 브로커는 접수와 동시에 지정가로 체결한다. 키움 모의 접수는 체결 확인 전이다.
  if (market === "CRYPTO") return "filled";
  return "sent";
}

function counterKey(sessionDate: string, currency: string, name: string): string {
  return `risk:${sessionDate}:${currency}:${name}`;
}

function auditFrom(
  request: OrderRequest,
  tradingMode: string,
  tradeExecution: boolean,
  decision: string,
  reasons: string[],
  notional: number | null,
  orderId: string | null,
  currency: string,
) {
  return {
    kind: request.strategy ?? "manual",
    symbol: request.symbol,
    side: request.side,
    quantity: request.quantity,
    notional,
    currency,
    decision,
    reasons,
    orderId,
    tradingMode,
    tradeExecution,
  };
}

export function strategyMasterEnabled(env: RuntimeEnv): boolean {
  return flag(env.STRATEGY_ENABLED);
}
