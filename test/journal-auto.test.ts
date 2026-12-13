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
