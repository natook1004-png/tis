import { describe, expect, it } from "vitest";
import { assessOrder, type RiskLimits } from "../src/trading/risk.js";
import { kiwoomBaseUrl, createKiwoomBroker } from "../src/trading/kiwoom.js";
import { sessionStatus } from "../src/trading/hours.js";
import { submitOrder } from "../src/trading/service.js";
import { listAudit, writeHalt } from "../src/trading/store.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, countingBroker, memoryKv, testEnv } from "./helpers.js";

const limits: RiskLimits = {
  maxOrderKrw: 1_000_000,
  maxOrderUsd: 1_000,
  maxDailyBuyKrw: 3_000_000,
  maxDailyBuyUsd: 3_000,
  maxPositionPct: 10,
  maxDailyLossKrw: 500_000,
  maxDailyLossUsd: 500,
  maxOrdersPerDay: 2,
  allowlist: ["NVDA", "005930"],
};

const openNow = new Date("2026-11-12T15:00:00Z");

describe("risk limits", () => {
  it("blocks an order whose notional cannot be measured", () => {
    const decision = assessOrder({
      symbol: "NVDA",
      side: "buy",
      quantity: 1,
      price: null,
      currency: "USD",
      limits,
      dailyBuy: 0,
      ordersToday: 0,
      portfolioValue: 10_000,
      positionValue: 0,
      portfolioQuality: "MEASURED",
      realizedPnl: 0,
      pnlQuality: "MEASURED",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.notional).toBeNull();
    expect(decision.reasons).toContain("NOTIONAL_UNMEASURED");
  });

  it("enforces amount, daily buy, position, loss, count, and allowlist", () => {
    expect(assessOrder(base({ symbol: "TSLA" })).reasons).toContain("ALLOWLIST");
    expect(assessOrder(base({ price: 2_000 })).reasons).toContain("MAX_ORDER_AMOUNT");
    expect(assessOrder(base({ dailyBuy: 2_500, price: 600 })).reasons).toContain("MAX_DAILY_BUY");
    expect(assessOrder(base({ positionValue: 9_500, price: 600, portfolioValue: 10_000 })).reasons).toContain("MAX_POSITION_PCT");
    expect(assessOrder(base({ portfolioQuality: "UNMEASURED", portfolioValue: null })).reasons).toContain("POSITION_UNMEASURED");
    expect(assessOrder(base({ pnlQuality: "UNMEASURED", realizedPnl: null })).reasons).toContain("DAILY_LOSS_UNMEASURED");
    expect(assessOrder(base({ realizedPnl: -500 })).halt).toBe(true);
    expect(assessOrder(base({ ordersToday: 2 })).reasons).toContain("MAX_ORDERS_PER_DAY");
    expect(assessOrder(base({ price: 100 })).allowed).toBe(true);
  });

  it("fails closed on NaN/Infinity inputs (2026-11-30 audit)", () => {
    for (const bad of [{ dailyBuy: Number.NaN }, { ordersToday: Number.NaN }, { realizedPnl: Number.NaN }, { positionValue: Number.NaN }, { portfolioValue: Number.POSITIVE_INFINITY }, { price: Number.POSITIVE_INFINITY }, { quantity: Number.NaN }]) {
      const d = assessOrder(base({ price: 100, ...bad }));
      expect(d.allowed).toBe(false);
      expect(d.reasons).toContain("NON_FINITE_INPUT");
    }
    const lim = { ...base().limits, maxOrdersPerDay: Number.NaN };
    expect(assessOrder(base({ price: 100, limits: lim })).reasons).toContain("NON_FINITE_INPUT");
  });
});

describe("trading gates", () => {
  it("keeps the broker idle when mode is off, halted, or live is not confirmed", async () => {
    const off = countingBroker();
    const offResult = await submitOrder(testEnv(), off, order(), openNow);
    expect(offResult.status).toBe("blocked");
    expect(off.orders).toHaveLength(0);

    const haltedEnv = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    await writeHalt(haltedEnv, "MANUAL_HALT");
    const haltedBroker = countingBroker();
    const halted = await submitOrder(haltedEnv, haltedBroker, order(), openNow);
    expect(halted.status).toBe("blocked");
    expect(haltedBroker.orders).toHaveLength(0);

    const live = countingBroker();
    const liveResult = await submitOrder(testEnv({ TRADING_MODE: "live", LIVE_TRADING_CONFIRM: "false", TICKER_ALLOWLIST: "NVDA" }), live, order(), openNow);
    expect(liveResult.reasons).toContain("LIVE_CONFIRMATION_REQUIRED");
    expect(live.orders).toHaveLength(0);
  });

  it("sends one paper order and then suppresses the same idempotency key", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    const broker = countingBroker();
    const request = { ...order(), idempotencyKey: "signal-nvda" };
    const first = await submitOrder(env, broker, request, openNow);
    const second = await submitOrder(env, broker, request, openNow);
    expect(first.status).toBe("sent");
    expect(first.orderPlaced).toBe(true);
    expect(first.tradeExecution).toBe(true);
    expect(second.status).toBe("duplicate");
    expect(broker.orders).toHaveLength(1);
    const records = await listAudit(env, 5);
    expect(JSON.stringify(records)).not.toContain("1234567890");
    expect(JSON.stringify(records)).not.toContain("appkey-test");
    expect(records[0]?.accountMasked).toBe("********90");
  });

  it("arms live only when the confirmation secret is exactly true", async () => {
    const env = testEnv({ TRADING_MODE: "live", LIVE_TRADING_CONFIRM: "true", TICKER_ALLOWLIST: "NVDA" });
    const broker = countingBroker();
    const result = await submitOrder(env, broker, order(), openNow);
    expect(result.status).toBe("sent");
    expect(result.liveTrading).toBe(true);
    expect(broker.orders).toHaveLength(1);
  });

  it("does not call the live host unless live mode is selected", async () => {
    expect(kiwoomBaseUrl("paper")).toBe("https://mockapi.kiwoom.com");
    expect(kiwoomBaseUrl("live")).toBe("https://api.kiwoom.com");
    const calls: { url: string; apiId: string | null; body: string }[] = [];
    const env = testEnv({ TIS_CACHE: memoryKv() });
    const broker = createKiwoomBroker(env, "paper", (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ url, apiId: headers.get("api-id"), body: String(init?.body ?? "") });
      if (url.endsWith("/oauth2/token")) {
        return new Response(JSON.stringify({ token: "token-test", token_type: "bearer", expires_dt: "20990101000000", return_code: 0 }), { status: 200 });
      }
      return new Response(JSON.stringify({ ord_no: "0001", return_code: 0 }), { status: 200 });
    }) as typeof fetch);
    const placed = await broker.placeOrder({ market: "US", symbol: "NVDA", side: "buy", quantity: 1, orderType: "limit", price: 100, exchange: "NASDAQ" });
    expect(placed.orderId).toBe("0001");
    expect(calls[0]?.url.startsWith("https://mockapi.kiwoom.com/oauth2/token")).toBe(true);
    expect(calls[1]?.url).toBe("https://mockapi.kiwoom.com/api/us/ordr");
    expect(calls[1]?.apiId).toBe("ust20000");
    expect(calls[0]?.body).toContain("appkey-test");
    expect(JSON.stringify(placed)).not.toContain("appkey-test");
    expect(JSON.stringify(placed)).not.toContain("1234567890");
  });

  it("knows a Thursday cash session from a weekend", () => {
    expect(sessionStatus("US", openNow).open).toBe(true);
    expect(sessionStatus("KR", new Date("2026-11-12T01:00:00Z")).open).toBe(true);
    expect(sessionStatus("KR", new Date("2026-11-14T01:00:00Z")).reason).toBe("WEEKEND");
  });
});

describe("order body (2026-11-30 audit)", () => {
  for (const [name, extra] of [["SELL 대문자", { side: "SELL" }], ["side 없음", { side: undefined }], ["모르는 orderType", { side: "buy", orderType: "stop" }], ["가격 0", { side: "buy", price: 0 }], ["가격 문자", { side: "buy", price: "100" }]] as const) {
    it("rejects " + name + " before any broker call", async () => {
      const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
      const broker = countingBroker();
      const response = await handleRequest(
        new Request("https://tis.example/api/trade/orders", {
          method: "POST",
          headers: { authorization: "Bearer trade-key-test" },
          body: JSON.stringify({ symbol: "NVDA", quantity: 1, price: 100, idempotencyKey: "audit-" + name, ...extra }),
        }),
        asWorkerEnv(env),
        { now: openNow, broker },
      );
      expect(response.status).toBe(400);
      expect(broker.orders.length).toBe(0);
    });
  }
});

describe("read key", () => {
  it("cannot place an order", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    const response = await handleRequest(
      new Request("https://tis.example/api/trade/orders", {
        method: "POST",
        headers: { authorization: "Bearer read-key-test" },
        body: JSON.stringify({ symbol: "NVDA", side: "buy", quantity: 1, price: 100, idempotencyKey: "x" }),
      }),
      asWorkerEnv(env),
      { now: openNow, broker: countingBroker() },
    );
    expect(response.status).toBe(403);
    const payload = (await response.json()) as { error: string };
    expect(payload.error).toBe("READ_KEY_CANNOT_TRADE");
  });
});

function base(overrides: Partial<Parameters<typeof assessOrder>[0]> = {}) {
  return {
    symbol: "NVDA",
    side: "buy" as const,
    quantity: 1,
    price: 100,
    currency: "USD" as const,
    limits,
    dailyBuy: 0,
    ordersToday: 0,
    portfolioValue: 10_000,
    positionValue: 0,
    portfolioQuality: "MEASURED" as const,
    realizedPnl: 0,
    pnlQuality: "MEASURED" as const,
    ...overrides,
  };
}

function order() {
  return { symbol: "NVDA", side: "buy" as const, quantity: 1, orderType: "limit" as const, price: 100, idempotencyKey: "one" };
}

describe("dashboard", () => {
  it("serves a read-only dashboard page without order controls", async () => {
    const { handleRequest } = await import("../src/server.js");
    const res = await handleRequest(new Request("https://tis.example/"), testEnv() as unknown as Env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("TIS 대시보드");
    expect(html).toContain('href="#status"');
    expect(html).toContain('href="#signals"');
    expect(html).toContain('href="#journal"');
    expect(html).toContain("position:sticky");
    expect(html).not.toContain("/api/trade/orders");
    expect(html).not.toContain("/api/trade/resume");
    expect(res.headers.get("content-security-policy")).toContain("connect-src 'self'");
  });
});
