import { describe, expect, it } from "vitest";
import { listPaperTrades, recordPaperTrade } from "../src/paper/ledger.js";
import { createCryptoPaperBroker } from "../src/trading/crypto-paper.js";
import { submitOrder } from "../src/trading/service.js";
import { writeHalt } from "../src/trading/store.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, countingBroker, testEnv } from "./helpers.js";

const now = new Date("2026-11-27T03:15:00.000Z");

describe("paper trade ledger", () => {
  it("stores a paper row with the required fields and drops a non-positive price", async () => {
    const env = testEnv();
    const saved = await recordPaperTrade(env, {
      timestamp: now.toISOString(),
      symbol: "btcusdt",
      market: "CRYPTO",
      side: "buy",
      qty: 0.01,
      price: 0,
      reason: "256 반전 확인",
      signal: "256",
      status: "blocked",
      orderId: null,
    });
    expect(saved.mode).toBe("paper");
    expect(saved.label).toBe("모의");
    expect(saved.symbol).toBe("BTCUSDT");
    expect(saved.price).toBeNull();
    expect(saved.priceKind).toBeNull();
    const view = await listPaperTrades(env, 10, now);
    expect(view.trades).toHaveLength(1);
    expect(view.trades[0]).toMatchObject({
      symbol: "BTCUSDT",
      market: "CRYPTO",
      side: "buy",
      qty: 0.01,
      reason: "256 반전 확인",
      signal: "256",
      mode: "paper",
      label: "모의",
      status: "blocked",
      origin: "ledger",
    });
  });

  it("ignores a stored row that is not paper", async () => {
    const env = testEnv();
    await env.TIS_CACHE.put("paper:trades:v1:index", JSON.stringify(["live-row"]));
    await env.TIS_CACHE.put("paper:trades:v1:live-row", JSON.stringify({
      id: "live-row",
      timestamp: now.toISOString(),
      symbol: "NVDA",
      market: "US",
      side: "buy",
      qty: 1,
      price: 100,
      reason: "live",
      signal: "256",
      mode: "live",
      label: "실거래",
      status: "sent",
      orderId: "live-1",
    }));
    const view = await listPaperTrades(env, 10, now);
    expect(view.trades).toEqual([]);
  });

  it("shows an older crypto-book fill once, then keeps the ledger copy after an order", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "BTCUSDT" });
    const broker = createCryptoPaperBroker(env.TIS_CACHE, { now: () => now });
    await broker.placeOrder({ market: "CRYPTO", symbol: "BTCUSDT", side: "buy", quantity: 0.01, orderType: "limit", price: 50, exchange: "MEXC" });
    const before = await listPaperTrades(env, 10, now);
    expect(before.trades).toHaveLength(1);
    expect(before.trades[0]).toMatchObject({ origin: "crypto-book", status: "filled", mode: "paper", label: "모의", price: 50, signal: null, reason: null });
    expect(before.book.quality).toBe("MEASURED");
    expect(before.book.cash).toBe(9999.5);
    expect(before.book.markQuality).toBe("UNMEASURED");
    expect(before.book.realizedToday).toBe(0);

    const placed = await submitOrder(env, broker, {
      symbol: "BTCUSDT",
      side: "buy",
      quantity: 0.02,
      orderType: "limit",
      price: 100,
      strategy: "256",
      whySummaryKo: "256 반전 확인",
      signalId: "256",
      idempotencyKey: "paper-btc",
    }, now);
    expect(placed.status).toBe("sent");
    expect(placed.orderPlaced).toBe(true);
    const orderId = "orderId" in placed ? placed.orderId : null;
    expect(orderId).toEqual(expect.any(String));
    const after = await listPaperTrades(env, 10, now);
    const same = after.trades.filter((row) => row.orderId === orderId);
    expect(same).toHaveLength(1);
    expect(same[0]).toMatchObject({
      origin: "ledger",
      status: "filled",
      market: "CRYPTO",
      side: "buy",
      qty: 0.02,
      price: 100,
      priceKind: "fill",
      reason: "256 반전 확인",
      signal: "256",
      mode: "paper",
      label: "모의",
    });
    expect(after.trades.filter((row) => row.origin === "crypto-book")).toHaveLength(1);
    expect(after.book.positions).toEqual([
      expect.objectContaining({ symbol: "BTCUSDT" }),
    ]);
  });

  it("records a Kiwoom-style paper acceptance as sent, not a fill", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    const broker = countingBroker();
    const placed = await submitOrder(env, broker, {
      symbol: "NVDA",
      side: "buy",
      quantity: 1,
      orderType: "limit",
      price: 100,
      strategy: "alpha",
      idempotencyKey: "paper-nvda",
    }, new Date("2026-11-12T15:00:00Z"));
    expect(placed.status).toBe("sent");
    expect(placed.orderPlaced).toBe(true);
    expect(broker.orders).toHaveLength(1);
    const view = await listPaperTrades(env, 5);
    expect(view.trades[0]).toMatchObject({ symbol: "NVDA", market: "US", status: "sent", priceKind: "order", signal: "alpha", mode: "paper", label: "모의" });
  });

  it("records a crypto paper broker rejection without changing the order result", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "BTCUSDT" });
    const broker = createCryptoPaperBroker(env.TIS_CACHE, { now: () => now });
    const placed = await submitOrder(env, broker, {
      symbol: "BTCUSDT",
      side: "sell",
      quantity: 0.01,
      orderType: "limit",
      price: 100,
      signalId: "256",
      idempotencyKey: "paper-short",
    }, now);
    expect(placed.status).toBe("sent");
    expect(placed.orderPlaced).toBe(true);
    const view = await listPaperTrades(env, 5, now);
    expect(view.trades[0]).toMatchObject({ status: "rejected", reason: "PAPER_POSITION_SHORT", signal: "256", mode: "paper", label: "모의" });
    expect(view.book.positions).toEqual([]);
  });

  it("records a halted paper decision and leaves live orders out of the ledger", async () => {
    const halted = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    await writeHalt(halted, "MANUAL_HALT");
    const haltedBroker = countingBroker();
    const blocked = await submitOrder(halted, haltedBroker, {
      symbol: "NVDA",
      side: "buy",
      quantity: 1,
      orderType: "limit",
      price: 100,
    }, new Date("2026-11-12T15:00:00Z"));
    expect(blocked.status).toBe("blocked");
    expect(haltedBroker.orders).toHaveLength(0);
    expect((await listPaperTrades(halted, 5)).trades[0]).toMatchObject({ status: "blocked", mode: "paper", label: "모의" });

    const live = testEnv({ TRADING_MODE: "live", LIVE_TRADING_CONFIRM: "true", TICKER_ALLOWLIST: "NVDA" });
    const liveBroker = countingBroker();
    const sent = await submitOrder(live, liveBroker, {
      symbol: "NVDA",
      side: "buy",
      quantity: 1,
      orderType: "limit",
      price: 100,
      idempotencyKey: "live-nvda",
    }, new Date("2026-11-12T15:00:00Z"));
    expect(sent.status).toBe("sent");
    expect(liveBroker.orders).toHaveLength(1);
    expect((await listPaperTrades(live, 5)).trades).toEqual([]);
  });

  it("still returns the order result when the paper ledger cannot be written", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    const original = env.TIS_CACHE.put.bind(env.TIS_CACHE);
    env.TIS_CACHE.put = async (key: string, value: string, options?: KVNamespacePutOptions) => {
      if (String(key).startsWith("paper:trades:")) throw new Error("kv down");
      return original(key, value, options);
    };
    const placed = await submitOrder(env, countingBroker(), {
      symbol: "NVDA",
      side: "buy",
      quantity: 1,
      orderType: "limit",
      price: 100,
      idempotencyKey: "paper-kv",
    }, new Date("2026-11-12T15:00:00Z"));
    expect(placed.status).toBe("sent");
    expect(placed.orderPlaced).toBe(true);
  });

  it("lists recent paper trades behind the read key and does not place an order", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "BTCUSDT" });
    const broker = createCryptoPaperBroker(env.TIS_CACHE, { now: () => now });
    const order = await handleRequest(
      new Request("https://tis.test/api/trade/orders", {
        method: "POST",
        headers: { authorization: "Bearer trade-key-test", "content-type": "application/json" },
        body: JSON.stringify({ symbol: "BTCUSDT", side: "buy", quantity: 0.01, price: 80, idempotencyKey: "http-paper", strategy: "256", whySummaryKo: "모의 확인", signalId: "256" }),
      }),
      asWorkerEnv(env),
      { now, broker },
    );
    expect(order.status).toBe(200);
    const orderBody = (await order.json()) as { status: string; orderPlaced: boolean };
    expect(orderBody.status).toBe("sent");
    expect(orderBody.orderPlaced).toBe(true);

    const anon = await handleRequest(new Request("https://tis.test/api/paper/trades"), asWorkerEnv(env));
    expect(anon.status).toBe(200);
    const wrong = await handleRequest(new Request("https://tis.test/api/paper/trades", { headers: { authorization: "Bearer wrong" } }), asWorkerEnv(env));
    expect(wrong.status).toBe(401);
    const denied = await handleRequest(
      new Request("https://tis.test/api/trade/orders", {
        method: "POST",
        headers: { authorization: "Bearer read-key-test", "content-type": "application/json" },
        body: JSON.stringify({ symbol: "BTCUSDT", side: "buy", quantity: 0.01, price: 80 }),
      }),
      asWorkerEnv(env),
      { now, broker },
    );
    expect(denied.status).toBe(403);

    const res = await handleRequest(new Request("https://tis.test/api/paper/trades?limit=5", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { trades: { symbol: string; status: string; reason: string | null; signal: string | null; mode: string; label: string }[]; count: number; mode: string; label: string; orderPlaced: boolean };
    expect(body.orderPlaced).toBe(false);
    expect(body.mode).toBe("paper");
    expect(body.label).toBe("모의");
    expect(body.count).toBe(1);
    expect(body.trades[0]).toMatchObject({ symbol: "BTCUSDT", status: "filled", reason: "모의 확인", signal: "256", mode: "paper", label: "모의" });
    expect(JSON.stringify(body)).not.toContain("trade-key-test");
    expect(JSON.stringify(body)).not.toContain("read-key-test");
    expect(JSON.stringify(body)).not.toContain("appkey-test");
  });
});
