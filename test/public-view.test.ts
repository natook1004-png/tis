import { describe, expect, it } from "vitest";
import { recordJournalEntry } from "../src/journal/store.js";
import { LENS_SIGNALS_KEY } from "../src/lens/route.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, testEnv } from "./helpers.js";

const base = { quantity: 1, price: 100, time: "2026-12-01T00:00:00.000Z", status: "filled" as const, signalId: null, whySummaryKo: null, strategy: "lens", orderId: null, fillPrice: 100, fillQuantity: 1, fillTime: "2026-12-01T00:00:00.000Z", exitPrice: null };

describe("키 없이 보기(2026-12-06)", () => {
  it("매매일지는 키 없이 모의 줄만, 키가 있으면 실거래 줄까지", async () => {
    const env = testEnv();
    await recordJournalEntry(env, { ...base, ticker: "BTCUSDT", side: "buy", mode: "paper" });
    await recordJournalEntry(env, { ...base, ticker: "005930", side: "buy", mode: "live" });
    const anon = await handleRequest(new Request("https://tis.test/api/journal"), asWorkerEnv(env));
    expect(anon.status).toBe(200);
    const a = (await anon.json()) as { trades: { mode: string }[] };
    expect(a.trades.map((t) => t.mode)).toEqual(["paper"]);
    const stats = await handleRequest(new Request("https://tis.test/api/journal/stats"), asWorkerEnv(env));
    expect(stats.status).toBe(200);
    const keyed = await handleRequest(new Request("https://tis.test/api/journal", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env));
    const k = (await keyed.json()) as { trades: { mode: string }[] };
    expect(k.trades.map((t) => t.mode).sort()).toEqual(["live", "paper"]);
  });

  it("렌즈 모의 판단 목록은 키 없이 보이고, 쓰기·분석 실행은 여전히 키가 필요하다", async () => {
    const env = testEnv();
    await env.TIS_CACHE.put(LENS_SIGNALS_KEY, JSON.stringify([{ symbol: "BTCUSDT", timeframe: "4h", time: "2026-12-01T00:00:00Z", event: "LONG_SETUP", decision: "LONG", mode: "paper" }]));
    const res = await handleRequest(new Request("https://tis.test/api/lens/signals"), asWorkerEnv(env));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { count: number }).count).toBe(1);
    const run = await handleRequest(new Request("https://tis.test/api/analysis/run", { method: "POST", body: "{}" }), asWorkerEnv(env));
    expect(run.status).toBe(401);
    const rules = await handleRequest(new Request("https://tis.test/api/tis5/rules"), asWorkerEnv(env));
    expect(rules.status).toBe(401);
  });
});
