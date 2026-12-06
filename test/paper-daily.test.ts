import { describe, expect, it } from "vitest";
import { createCryptoPaperBroker } from "../src/trading/crypto-paper.js";
import { recordJournalEntry } from "../src/journal/store.js";
import { DAILY_INDEX_KEY, listPaperDaily, runPaperDailySnapshot, snapshotDate } from "../src/jobs/paper-daily.js";
import { scheduledJobs } from "../src/jobs/schedule.js";
import { ANALYSIS_CRON } from "../src/macro/panel.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, testEnv } from "./helpers.js";

const bars = (close: number) =>
  Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.UTC(2026, 9, 26 + i)).toISOString(), open: close, high: close + 1, low: close - 1, close: close + i * 0.1, volume: 1000 + i }));

describe("scheduled job dispatch", () => {
  const at = (iso: string) => Date.parse(iso);
  it("keeps the 15-minute trade job and adds analysis at 07:30 KST on weekdays only", () => {
    expect(scheduledJobs("*/15 * * * *", at("2026-11-25T03:15:00Z"))).toEqual(["trade"]);
    expect(scheduledJobs("*/15 * * * *", at("2026-11-24T22:30:00Z"))).toEqual(["trade", "analysis"]); // Tue
    expect(scheduledJobs("*/15 * * * *", at("2026-11-28T22:30:00Z"))).toEqual(["trade"]); // Sat UTC
    expect(scheduledJobs("*/15 * * * *", at("2026-11-24T22:45:00Z"))).toEqual(["trade", "lens-compare"]); // 매시 45분 = AI 렌즈 비교 칸(2026-12-06)
  });
  it("adds the paper daily record once a day at 09:00 KST, weekends included", () => {
    expect(scheduledJobs("*/15 * * * *", at("2026-11-26T00:00:00Z"))).toEqual(["trade", "paper-daily"]);
    expect(scheduledJobs("*/15 * * * *", at("2026-11-29T00:00:00Z"))).toEqual(["trade", "paper-daily"]);
    expect(scheduledJobs("*/15 * * * *", at("2026-11-26T00:15:00Z"))).toEqual(["trade", "lens"]); // 00:15 UTC = 4시간봉 마감 뒤 AI 렌즈 기록 칸(2026-12-06)
  });
  it("still runs analysis alone if the old analysis cron comes back", () => {
    expect(scheduledJobs(ANALYSIS_CRON, at("2026-11-24T22:30:00Z"))).toEqual(["analysis"]);
  });
});

describe("paper daily record", () => {
  it("records the previous UTC day from the real paper book, once", async () => {
    const env = testEnv({ STRATEGY_SYMBOLS: "BTCUSDT,ETHUSDT" });
    const day = new Date("2026-11-25T10:00:00Z");
    const broker = createCryptoPaperBroker(env.TIS_CACHE, { now: () => day });
    await broker.placeOrder({ market: "CRYPTO", symbol: "BTCUSDT", side: "buy", quantity: 0.01, price: 100, orderType: "limit" } as never);
    await broker.placeOrder({ market: "CRYPTO", symbol: "BTCUSDT", side: "sell", quantity: 0.005, price: 120, orderType: "limit" } as never);
    await recordJournalEntry(env, { ticker: "BTCUSDT", side: "buy", quantity: 0.01, price: 100, time: "2026-11-25T10:00:00.000Z", mode: "paper", status: "filled", signalId: null, whySummaryKo: null, strategy: "256", orderId: "o1", fillPrice: 100, fillQuantity: 0.01, fillTime: "2026-11-25T10:00:00.000Z", exitPrice: null });
    await recordJournalEntry(env, { ticker: "BTCUSDT", side: "sell", quantity: 0.005, price: 120, time: "2026-11-25T11:00:00.000Z", mode: "paper", status: "filled", signalId: null, whySummaryKo: null, strategy: "256", orderId: "o2", fillPrice: 120, fillQuantity: 0.005, fillTime: "2026-11-25T11:00:00.000Z", exitPrice: null });
    await recordJournalEntry(env, { ticker: "ETHUSDT", side: "buy", quantity: 1, price: 50, time: "2026-11-25T12:00:00.000Z", mode: "paper", status: "blocked", signalId: null, whySummaryKo: null, strategy: "256", orderId: null, fillPrice: null, fillQuantity: null, fillTime: null, exitPrice: null });

    const runAt = new Date("2026-11-26T00:00:00Z");
    expect(snapshotDate(runAt)).toBe("2026-11-25");
    const loads: string[] = [];
    const first = await runPaperDailySnapshot(env, runAt, async (s) => { loads.push(s); return s === "BTCUSDT" ? bars(110) : []; });
    expect(first).toEqual({ written: true, date: "2026-11-25" });
    expect(loads).toEqual(["BTCUSDT", "ETHUSDT"]);

    const [snap] = await listPaperDaily(env, 30);
    expect(snap?.orderPlaced).toBe(false);
    expect(snap?.book).toMatchObject({ quality: "MEASURED", realizedPnl: 0.1, fillCount: 2, markQuality: "MEASURED" });
    expect(snap?.book.positions).toEqual([{ symbol: "BTCUSDT", qty: 0.005, avg: 100, mark: expect.closeTo(112.9, 5) }]);
    expect(snap?.journal).toEqual({ intents: 0, filled: 2, blocked: 1, rejected: 0, uncertain: 0 });
    expect(snap?.performance).toMatchObject({ tradeCount: 1, winRatePct: 100, totalPnl: 0.1 });
    expect(snap?.signals.find((s) => s.symbol === "ETHUSDT")).toMatchObject({ close: null, dataHealthy: false });
    expect(snap?.warnings).toContain("NO_BARS:ETHUSDT");
    expect(snap?.summary).toContain("실주문 여부: 없음");

    const second = await runPaperDailySnapshot(env, new Date("2026-11-26T00:05:00Z"), async () => bars(1));
    expect(second.written).toBe(false);
    expect(JSON.parse((await env.TIS_CACHE.get(DAILY_INDEX_KEY)) ?? "[]")).toEqual(["2026-11-25"]);
  });

  it("marks a missing book as unmeasured instead of zero and survives a bar load error", async () => {
    const env = testEnv({ STRATEGY_SYMBOLS: "BTCUSDT" });
    await runPaperDailySnapshot(env, new Date("2026-11-27T00:00:00Z"), async () => { throw new Error("network"); });
    const [snap] = await listPaperDaily(env, 5);
    expect(snap?.book).toMatchObject({ quality: "UNMEASURED", cash: null, realizedPnl: null });
    expect(snap?.warnings).toEqual(expect.arrayContaining(["PAPER_BOOK_MISSING", "BARS_LOAD_FAILED:BTCUSDT"]));
    expect(snap?.performance).toMatchObject({ tradeCount: 0, winRatePct: null });
  });

  it("serves the records at /api/paper/daily behind the read key", async () => {
    const env = testEnv({ STRATEGY_SYMBOLS: "" });
    await runPaperDailySnapshot(env, new Date("2026-11-27T00:00:00Z"), async () => []);
    await runPaperDailySnapshot(env, new Date("2026-11-28T00:00:00Z"), async () => []);
    const anon = await handleRequest(new Request("https://tis.test/api/paper/daily?limit=5"), asWorkerEnv(env));
    expect(anon.status).toBe(200);
    const wrong = await handleRequest(new Request("https://tis.test/api/paper/daily?limit=5", { headers: { authorization: "Bearer wrong" } }), asWorkerEnv(env));
    expect(wrong.status).toBe(401);
    const res = await handleRequest(new Request("https://tis.test/api/paper/daily?limit=5", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { days: { date: string }[]; count: number; orderPlaced: boolean };
    expect(body.orderPlaced).toBe(false);
    expect(body.days.map((d) => d.date)).toEqual(["2026-11-27", "2026-11-26"]);
  });
});
