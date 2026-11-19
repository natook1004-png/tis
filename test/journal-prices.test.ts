import { describe, expect, it } from "vitest";
import { journalStats, withPnl, type JournalEntry } from "../src/journal/pnl.js";
import { recordJournalEntry, updateJournalNote } from "../src/journal/store.js";
import { fetchWithFallback, parseNaverChart, parseStooqCsv, sourceOrder } from "../src/market/fallback.js";
import { emptyMarketResult } from "../src/market/types.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, countingBroker, testEnv } from "./helpers.js";

describe("trade journal", () => {
  it("computes FIFO realized PnL and leaves an unmarked open lot unmeasured", () => {
    const rows = withPnl(
      [
        trade({ id: "b", side: "buy", time: "2026-11-01T00:00:00.000Z", fillPrice: 100, fillQuantity: 2 }),
        trade({ id: "s", side: "sell", time: "2026-11-02T00:00:00.000Z", fillPrice: 110, fillQuantity: 1 }),
      ],
      new Map([["NVDA", 90]]),
    );
    expect(rows.find((row) => row.id === "s")?.realizedPnl).toBe(10);
    expect(rows.find((row) => row.id === "b")?.unrealizedPnl).toBe(-10);
    const unmarked = withPnl([trade({ id: "b2", side: "buy", fillPrice: 100, fillQuantity: 1 })]);
    expect(unmarked[0]?.unrealizedPnl).toBeNull();
    expect(unmarked[0]?.realizedPnl).toBeNull();
    const stats = journalStats(rows);
    expect(stats.count).toBe(1);
    expect(stats.winRate).toBe(1);
    expect(stats.avgPnl).toBe(10);
    expect(journalStats([]).winRate).toBeNull();
    expect(journalStats([]).avgPnl).toBeNull();
  });

  it("stores a note without placing an order", async () => {
    const env = testEnv({ TRADING_MODE: "off" });
    const broker = countingBroker();
    const saved = await recordJournalEntry(env, trade({ id: "ignored" }));
    const denied = await handleRequest(
      new Request(`https://tis.example/api/journal/${saved.id}/note`, {
        method: "POST",
        headers: { authorization: "Bearer read-key-test" },
        body: JSON.stringify({ reason: "nope" }),
      }),
      asWorkerEnv(env),
      { broker },
    );
    expect(denied.status).toBe(403);
    const noted = await handleRequest(
      new Request(`https://tis.example/api/journal/${saved.id}/note`, {
        method: "POST",
        headers: { authorization: "Bearer trade-key-test" },
        body: JSON.stringify({ reason: "추세 확인", tags: ["watch"] }),
      }),
      asWorkerEnv(env),
      { broker },
    );
    expect(noted.status).toBe(200);
    expect(broker.orders).toHaveLength(0);
    const updated = await updateJournalNote(env, saved.id, {});
    expect(updated?.notes.reason).toBe("추세 확인");
    const stats = await handleRequest(new Request("https://tis.example/api/journal/stats", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env));
    const body = (await stats.json()) as { orderPlaced: boolean; winRate: number | null };
    expect(body.orderPlaced).toBe(false);
    expect(body.winRate).toBeNull();
  });
});

describe("price source fallback", () => {
  it("tries Yahoo then Stooq and does not call Naver for a US symbol", async () => {
    const calls: string[] = [];
    const result = await fetchWithFallback("NVDA", [
      { id: "yahoo", load: async () => { calls.push("yahoo"); return emptyMarketResult("NVDA", "yahoo", ["NO_BARS"]); } },
      { id: "stooq", load: async () => { calls.push("stooq"); return { ...emptyMarketResult("NVDA", "stooq", []), bars: [bar()], quality: "PARTIAL" }; } },
      { id: "naver", load: async () => { calls.push("naver"); return emptyMarketResult("NVDA", "naver", []); } },
    ]);
    expect(sourceOrder("NVDA")).toEqual(["yahoo", "stooq"]);
    expect(calls).toEqual(["yahoo", "stooq"]);
    expect(result.source).toBe("stooq");
    expect(result.sourcesTried).toEqual(["yahoo", "stooq"]);
  });

  it("uses Naver only after Yahoo and Stooq fail for a KR code and skips blank prices", async () => {
    const calls: string[] = [];
    const result = await fetchWithFallback("005930", [
      { id: "yahoo", load: async () => { calls.push("yahoo"); throw new Error("down"); } },
      { id: "stooq", load: async () => { calls.push("stooq"); return emptyMarketResult("005930", "stooq", ["NO_BARS"]); } },
      { id: "naver", load: async () => { calls.push("naver"); return { ...emptyMarketResult("005930", "naver", []), bars: parseNaverChart(naverBody()), quality: "PARTIAL" }; } },
    ]);
    expect(sourceOrder("005930")).toEqual(["yahoo", "stooq", "naver"]);
    expect(calls).toEqual(["yahoo", "stooq", "naver"]);
    expect(result.bars).toHaveLength(1);
    expect(result.bars[0]?.close).toBe(105);
    expect(parseStooqCsv("Date,Open,High,Low,Close,Volume\n2024-01-02,1,2,1,0,10\n2024-01-03,10,11,9,10,5\n")).toHaveLength(1);
  });
});

function trade(overrides: Partial<JournalEntry> & { id: string }): JournalEntry {
  return {
    ticker: "NVDA",
    side: "buy",
    quantity: 1,
    price: 100,
    time: "2026-11-01T00:00:00.000Z",
    mode: "paper",
    status: "filled",
    signalId: "reversal256:NVDA:2026-11-01",
    whySummaryKo: "256 반전 확인",
    strategy: "256",
    orderId: null,
    fillPrice: 100,
    fillQuantity: 1,
    fillTime: "2026-11-01T00:00:00.000Z",
    notes: { reason: null, review: null, tags: [] },
    exitPrice: null,
    ...overrides,
    id: overrides.id,
  };
}

function bar() {
  return { date: "2026-11-12T00:00:00.000Z", open: 10, high: 11, low: 9, close: 10, volume: 1 };
}

function naverBody(): string {
  return `[["날짜","시가","고가","저가","종가","거래량"],["20241112", 100, 110, 90, "", 1],["20241113", 100, 110, 90, 105, 10]]`;
}
