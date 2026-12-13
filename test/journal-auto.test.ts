import { describe, expect, it } from "vitest";
import { autoSyncPaperTradesToJournal, journalAutoRoute } from "../src/analysis-journal.js";

describe("journal-auto", () => {
  it("runs autoSyncPaperTradesToJournal safely with mock env", async () => {
    const mockKv = {
      data: new Map<string, string>(),
      async get(key: string) { return this.data.get(key) ?? null; },
      async put(key: string, val: string) { this.data.set(key, val); },
      async list() { return { keys: [] }; },
    };
    const mockEnv: any = { TIS_CACHE: mockKv };
    const res = await autoSyncPaperTradesToJournal(mockEnv);
    expect(res).toBeDefined();
    expect(res.syncedCount).toBeGreaterThanOrEqual(0);
  });

  it("journalAutoRoute returns expected format", async () => {
    const mockKv = {
      data: new Map<string, string>(),
      async get() { return null; },
      async put() {},
      async list() { return { keys: [] }; },
    };
    const mockEnv: any = { TIS_CACHE: mockKv };
    const res = await journalAutoRoute(mockEnv);
    expect(res.ok).toBe(true);
    expect(res.orderPlaced).toBe(false);
  });
});

describe("journal-auto paper ledger sync", () => {
  function kvEnv(): any {
    const data = new Map<string, string>();
    return {
      TIS_CACHE: {
        data,
        async get(key: string) { return data.get(key) ?? null; },
        async put(key: string, val: string) { data.set(key, val); },
        async list() { return { keys: [] }; },
      },
    };
  }
  const base = { timestamp: "2026-12-13T01:00:00.000Z", market: "US" as const, side: "buy" as const, price: 100, reason: "test", orderId: null };

  it("copies quantity, signal and status from the paper ledger and does not duplicate on rerun", async () => {
    const { recordPaperTrade } = await import("../src/paper/ledger.js");
    const { listJournal } = await import("../src/journal/store.js");
    const env = kvEnv();
    await recordPaperTrade(env, { ...base, symbol: "aapl", qty: 3, signal: "ALPHA_ENTRY", status: "filled" });
    await recordPaperTrade(env, { ...base, symbol: "msft", qty: 2, signal: null, status: "blocked" });

    const first = await autoSyncPaperTradesToJournal(env);
    expect(first.syncedCount).toBe(2);
    const journal = await listJournal(env, 10);
    const aapl = journal.find((j) => j.ticker === "AAPL")!;
    expect(aapl.quantity).toBe(3);
    expect(aapl.strategy).toBe("ALPHA_ENTRY");
    expect(aapl.status).toBe("filled");
    expect(aapl.fillQuantity).toBe(3);
    const msft = journal.find((j) => j.ticker === "MSFT")!;
    expect(msft.status).toBe("blocked");
    expect(msft.strategy).toBe("PAPER_AUTO");
    expect(msft.fillPrice).toBeNull();

    const second = await autoSyncPaperTradesToJournal(env);
    expect(second.syncedCount).toBe(0);
    expect(second.skippedCount).toBe(2);
    expect((await listJournal(env, 10)).length).toBe(2);
  });

  it("skips a paper trade whose quantity was not measured instead of inventing one", async () => {
    const { paperTradeToJournalInput } = await import("../src/analysis-journal.js");
    const trade: any = { id: "t1", ...base, symbol: "AAPL", qty: null, signal: null, status: "filled", priceKind: "fill", mode: "paper", label: "모의", origin: "ledger" };
    expect(paperTradeToJournalInput(trade, "t1")).toBeNull();
    expect(paperTradeToJournalInput({ ...trade, qty: 1, status: "duplicate" }, "t1")).toBeNull();
  });
});
