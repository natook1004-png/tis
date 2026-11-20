import { afterEach, describe, expect, it, vi } from "vitest";
import { Cookie, CookieJar } from "tough-cookie";
import { fetchWithFallback } from "../src/market/fallback.js";
import { emptyMarketResult } from "../src/market/types.js";
import { KvCookieStore } from "../src/market/yahoo.js";
import { handleRequest } from "../src/server.js";
import { testEnv } from "./helpers.js";

const kv = () => {
  const map = new Map<string, string>();
  return { get: async (k: string) => map.get(k) ?? null, put: async (k: string, v: string) => void map.set(k, v) };
};

describe("KvCookieStore (Grok 수정안)", () => {
  it("calls the callback that tough-cookie passes", async () => {
    const store = new KvCookieStore(kv(), "c");
    await store.load();
    const cookie = Cookie.parse("B=abc; Domain=yahoo.com; Path=/") as Cookie;
    await new Promise<void>((resolve, reject) => (store.putCookie as (c: Cookie, cb: (e: Error | null) => void) => void)(cookie, (e) => (e ? reject(e) : resolve())));
    const found = await new Promise<Cookie[]>((resolve, reject) =>
      (store.findCookies as (d: string, p: string, a: boolean, cb: (e: Error | null, r?: Cookie[]) => void) => void)("finance.yahoo.com", "/", false, (e, r) => (e ? reject(e) : resolve(r ?? []))),
    );
    expect(found.map((c) => c.key)).toEqual(["B"]);
  });

  it("works inside a real CookieJar without hanging", async () => {
    const jar = new CookieJar(new KvCookieStore(kv(), "c"));
    await jar.setCookie("A=1; Path=/", "https://query1.finance.yahoo.com/");
    const text = await jar.getCookieString("https://query1.finance.yahoo.com/v8/");
    expect(text).toBe("A=1");
  });

  it("does not fail when saving to KV fails", async () => {
    const store = new KvCookieStore({ get: async () => null, put: async () => { throw new Error("kv down"); } }, "c");
    await expect(store.putCookie(Cookie.parse("A=1") as Cookie)).resolves.toBeUndefined();
  });
});

describe("fetchWithFallback timeout", () => {
  afterEach(() => vi.useRealTimers());

  it("moves to the next source when one never answers", async () => {
    vi.useFakeTimers();
    const bars = [{ date: "2026-01-02T00:00:00.000Z", open: 1, high: 1, low: 1, close: 1, volume: 1 }];
    const pending = fetchWithFallback("005930", [
      { id: "yahoo", load: () => new Promise(() => {}) },
      { id: "naver", load: async () => ({ ...emptyMarketResult("005930", "naver", []), bars, quality: "MEASURED" as const }) },
    ]);
    await vi.advanceTimersByTimeAsync(10_001);
    const result = await pending;
    expect(result.source).toBe("naver");
    expect(result.sourcesTried).toEqual(["yahoo", "naver"]);
  });
});

describe("/api/elliott without a key", () => {
  it("serves cached analysis with no key and ignores refresh", async () => {
    const env = testEnv();
    const bars = Array.from({ length: 80 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString(), open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));
    await env.TIS_CACHE.put("bars:v1:TEST:auto", JSON.stringify({ symbol: "TEST", bars, source: "cache-test", asOf: null, splitAdjusted: false, quality: "MEASURED", missing: [] }));
    const response = await handleRequest(new Request("https://tis.test/api/elliott?symbol=TEST&refresh=1"), env as unknown as Env);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { source: string; orderPlaced: boolean };
    expect(body.source).toBe("cache-test");
    expect(body.orderPlaced).toBe(false);
  });

  it("still rejects a wrong key when refresh is asked", async () => {
    const response = await handleRequest(new Request("https://tis.test/api/elliott?symbol=TEST&refresh=1", { headers: { authorization: "Bearer wrong" } }), testEnv() as unknown as Env);
    expect(response.status).toBe(401);
  });

  it("keeps other APIs behind the key", async () => {
    const response = await handleRequest(new Request("https://tis.test/api/tis5/rules"), testEnv() as unknown as Env);
    expect(response.status).toBe(401);
  });
});

describe("yahoo source end to end (fake network)", () => {
  it("answers instead of hanging when Yahoo sets cookies", async () => {
    const { createYahooSource } = await import("../src/market/yahoo.js");
    const fakeFetch = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      const headers = new Headers({ "set-cookie": "A3=d=x; Domain=.yahoo.com; Path=/; Secure", "content-type": "text/plain" });
      if (url.includes("getcrumb")) return new Response("crumb123", { status: 200, headers });
      if (url.includes("/v8/finance/chart/")) {
        const t = 1_767_312_000;
        return new Response(JSON.stringify({ chart: { result: [{ meta: { currency: "USD", symbol: "TEST", exchangeName: "X", instrumentType: "EQUITY", firstTradeDate: t, regularMarketTime: t, gmtoffset: 0, timezone: "UTC", exchangeTimezoneName: "UTC", regularMarketPrice: 1, chartPreviousClose: 1, priceHint: 2, dataGranularity: "1d", range: "", validRanges: [] }, timestamp: [t], indicators: { quote: [{ open: [1], high: [1], low: [1], close: [1], volume: [1] }], adjclose: [{ adjclose: [1] }] } }], error: null } }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response("<html></html>", { status: 200, headers });
    }) as typeof fetch;
    const source = createYahooSource(testEnv().TIS_CACHE, fakeFetch);
    const result = await Promise.race([source.getDailyBars("TEST", 30), new Promise<string>((r) => setTimeout(() => r("HUNG"), 5_000))]);
    expect(result).not.toBe("HUNG");
  });
});
