import { describe, expect, it, vi } from "vitest";
import { createMexcBroker, signMexcQuery } from "../src/trading/mexc.js";
import { assessCryptoOrder, type CryptoOrderRiskInput } from "../src/trading/mexc-risk.js";
import { BrokerRejected, BrokerUncertain } from "../src/trading/types.js";

function baseCryptoInput(overrides: Partial<CryptoOrderRiskInput> = {}): CryptoOrderRiskInput {
  return {
    symbol: "BTCUSDT",
    side: "buy",
    price: 50000,
    quantity: 0.01,
    leverage: 3,
    marginMode: "isolated",
    liquidationPrice: 35000,
    stepSize: 0.001,
    tickSize: 0.1,
    exchangeStatus: "TRADING",
    tickerTimestampMs: 1_700_000_000_000,
    nowMs: 1_700_000_001_000,
    dailyBuyUsd: 0,
    ordersToday: 0,
    pnlQuality: "MEASURED",
    realizedPnlUsd: 0,
    limits: {
      maxOrderUsd: 1000,
      maxDailyBuyUsd: 3000,
      maxDailyLossUsd: 200,
      maxOrdersPerDay: 10,
      maxLeverage: 5,
      requireIsolatedMargin: true,
      minLiquidationDistancePct: 15,
      maxTickerAgeMs: 5000,
      allowlist: ["BTCUSDT", "ETHUSDT"],
    },
    ...overrides,
  };
}

describe("mexc broker adapter", () => {
  it("computes deterministic HMAC-SHA256 hex signatures", async () => {
    const sig = await signMexcQuery("symbol=BTCUSDT&timestamp=1700000000000", "test-secret");
    expect(sig).toMatch(/^[0-9a-f]{64}$/);
  });

  it("never calls live endpoint in paper mode", async () => {
    const fetchSpy = vi.fn();
    const broker = createMexcBroker({
      mode: "paper",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    const res = await broker.placeOrder({
      market: "US",
      symbol: "BTCUSDT",
      side: "buy",
      quantity: 0.01,
      orderType: "limit",
      price: 50000,
      exchange: "MEXC",
    });
    expect(res.accepted).toBe(true);
    expect(res.returnCode).toBe("PAPER");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("throws BrokerRejected on 4xx business rejection", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ code: -1013, msg: "Filter failure: LOT_SIZE" }), { status: 400 }),
    );
    const broker = createMexcBroker({
      mode: "live",
      apiKey: "k",
      secretKey: "s",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      broker.placeOrder({
        market: "US",
        symbol: "BTCUSDT",
        side: "buy",
        quantity: 0.01,
        orderType: "limit",
        price: 50000,
        exchange: "MEXC",
      }),
    ).rejects.toBeInstanceOf(BrokerRejected);
  });

  it("throws BrokerUncertain on network timeout/abort", async () => {
    const fetchMock = vi.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    const broker = createMexcBroker({
      mode: "live",
      apiKey: "k",
      secretKey: "s",
      timeoutMs: 20,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      broker.placeOrder({
        market: "US",
        symbol: "BTCUSDT",
        side: "buy",
        quantity: 0.01,
        orderType: "market",
        price: null,
        exchange: "MEXC",
      }),
    ).rejects.toBeInstanceOf(BrokerUncertain);
  });
});

describe("crypto risk gates", () => {
  it("allows a valid isolated order within all limits", () => {
    const decision = assessCryptoOrder(baseCryptoInput());
    expect(decision.allowed).toBe(true);
    expect(decision.halt).toBe(false);
    expect(decision.reasons).toEqual([]);
  });

  it("blocks exchange maintenance and stale tickers", () => {
    const decision = assessCryptoOrder(
      baseCryptoInput({
        exchangeStatus: "MAINTENANCE",
        tickerTimestampMs: 1_700_000_000_000,
        nowMs: 1_700_000_020_000,
      }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("EXCHANGE_MAINTENANCE");
    expect(decision.reasons).toContain("STALE_OR_MISSING_TICKER");
  });

  it("blocks cross margin, excessive leverage, thin liquidation buffer, and NaN quantity", () => {
    const decision = assessCryptoOrder(
      baseCryptoInput({
        marginMode: "cross",
        leverage: 20,
        liquidationPrice: 48000,
        quantity: Number.NaN,
      }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("ISOLATED_MARGIN_REQUIRED");
    expect(decision.reasons).toContain("MAX_LEVERAGE_EXCEEDED");
    expect(decision.reasons).toContain("LIQUIDATION_BUFFER_TOO_THIN");
    expect(decision.reasons).toContain("NOTIONAL_UNMEASURED");
  });

  it("triggers halt when realized daily loss reaches maxDailyLossUsd", () => {
    const decision = assessCryptoOrder(
      baseCryptoInput({
        realizedPnlUsd: -200,
      }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.halt).toBe(true);
    expect(decision.reasons).toContain("DAILY_LOSS_HALT");
  });
});
