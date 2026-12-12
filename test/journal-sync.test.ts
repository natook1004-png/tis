import { describe, expect, it } from "vitest";
import { autoSyncJournalRoute, syncJournalFromTrades } from "../src/analysis-journal-sync.js";

function createMockEnv() {
  const store = new Map<string, string>();
  return {
    TIS_JOURNAL: {
      get: async (key: string) => store.get(key) ?? null,
      put: async (key: string, val: string) => store.set(key, val),
      list: async () => ({ keys: Array.from(store.keys()).map((k) => ({ name: k })) }),
    },
    TIS_PAPER: {
      get: async () => null,
      list: async () => ({ keys: [] }),
    },
  } as any;
}

describe("Journal Auto Sync", () => {
  it("syncs trade entries into journal and skips duplicates", async () => {
    const env = createMockEnv();
    const trades = [
      { ticker: "AAPL", side: "buy" as const, quantity: 10, price: 150, time: "2026-12-11T10:00:00.000Z", notes: "Auto sync test" },
      { ticker: "AAPL", side: "buy" as const, quantity: 10, price: 150, time: "2026-12-11T10:00:00.000Z", notes: "Auto sync test duplicate" },
    ];

    const result = await syncJournalFromTrades(env, trades);
    expect(result.syncedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.items.length).toBe(1);
    expect(result.items[0].ticker).toBe("AAPL");
  });

  it("handles autoSyncJournalRoute with empty body gracefully", async () => {
    const env = createMockEnv();
    const res = await autoSyncJournalRoute(env, {});
    expect(res.ok).toBe(true);
    expect(res.orderPlaced).toBe(false);
  });
});
