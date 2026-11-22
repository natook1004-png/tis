import { describe, expect, it } from "vitest";
import { marketOfSymbol, sessionStatus } from "../src/trading/hours.js";
import { createCryptoPaperBroker, routeCryptoPaper } from "../src/trading/crypto-paper.js";
import { submitOrder } from "../src/trading/service.js";
import { yahooSymbol } from "../src/market/yahoo.js";
import { countingBroker, testEnv } from "./helpers.js";

const now = new Date("2026-11-23T03:00:00Z"); // 일요일이어도 코인은 열림
const order = (over = {}) => ({ symbol: "BTCUSDT", side: "buy" as const, quantity: 0.001, orderType: "limit" as const, price: 90_000, idempotencyKey: "t-btc", ...over });

describe("crypto paper trading (2026-11-23)", () => {
  it("recognises coin pairs and keeps the session open 24/7", () => {
    expect(marketOfSymbol("BTCUSDT")).toBe("CRYPTO");
    expect(marketOfSymbol("NVDA")).toBe("US");
    expect(sessionStatus("CRYPTO", now)).toMatchObject({ open: true, quality: "MEASURED" });
    expect(yahooSymbol("BTCUSDT")).toBe("BTC-USD");
    expect(yahooSymbol("ETHUSDT")).toBe("ETH-USD");
  });

  it("fills a paper coin order without touching any exchange or the Kiwoom broker", async () => {
    const kiwoom = countingBroker();
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "BTCUSDT", KIWOOM_APPKEY: "", KIWOOM_SECRETKEY: "", KIWOOM_ACCOUNT_NO: "" });
    const broker = routeCryptoPaper(kiwoom, createCryptoPaperBroker(env.TIS_CACHE, { now: () => now }));
    const realFetch = globalThis.fetch;
    let fetched = 0;
    globalThis.fetch = (async () => { fetched += 1; return new Response("{}"); }) as typeof fetch;
    try {
      const result = await submitOrder(env, broker, order(), now);
      expect(result.status).toBe("sent");
      expect(fetched).toBe(0);
      expect(kiwoom.orders).toHaveLength(0);
      const bal = await broker.getBalance("CRYPTO");
      expect(bal.positions).toEqual([{ symbol: "BTCUSDT", marketValue: 90 }]);
      expect(bal.portfolioValue).toBe(10_000);
      const sell = await submitOrder(env, broker, order({ side: "sell", price: 100_000, idempotencyKey: "t-btc-sell" }), now);
      expect(sell.status).toBe("sent");
      expect((await broker.getDailyPnl("CRYPTO")).realizedPnl).toBe(10);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("blocks coin orders in live mode (paper only)", async () => {
    const broker = countingBroker();
    const env = testEnv({ TRADING_MODE: "live", LIVE_TRADING_CONFIRM: "true", TICKER_ALLOWLIST: "BTCUSDT" });
    const result = await submitOrder(env, broker, order({ idempotencyKey: "t-live" }), now);
    expect(result.status).toBe("blocked");
    expect(result.reasons).toContain("CRYPTO_PAPER_ONLY");
    expect(broker.orders).toHaveLength(0);
  });

  it("still applies the risk limits to coin orders", async () => {
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "BTCUSDT" });
    const broker = routeCryptoPaper(countingBroker(), createCryptoPaperBroker(env.TIS_CACHE));
    const result = await submitOrder(env, broker, order({ quantity: 1, idempotencyKey: "t-big" }), now); // 90,000 USD > 1,000 USD 한도
    expect(result.status).toBe("rejected");
  });

  it("keeps Kiwoom orders on the Kiwoom broker", async () => {
    const kiwoom = countingBroker();
    const env = testEnv({ TRADING_MODE: "paper", TICKER_ALLOWLIST: "NVDA" });
    const broker = routeCryptoPaper(kiwoom, createCryptoPaperBroker(env.TIS_CACHE));
    await submitOrder(env, broker, { symbol: "NVDA", side: "buy", quantity: 1, orderType: "limit", price: 100, idempotencyKey: "t-nvda" }, new Date("2026-11-12T15:00:00Z"));
    expect(kiwoom.orders).toHaveLength(1);
  });
});
