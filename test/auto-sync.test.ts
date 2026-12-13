import { describe, it, expect, vi } from "vitest";
import { autoSync } from "../src/auto-sync.js";
import * as syncModule from "../src/sync/user-trades.js";

describe("autoSync", () => {
  it("fails without userId", async () => {
    const result = await autoSync({} as any, {});
    expect(result).toEqual({ success: false, error: "USER_ID_REQUIRED" });
  });

  it("calls syncUserTrades and returns success", async () => {
    const mock = vi.spyOn(syncModule, "syncUserTrades").mockResolvedValue();
    const result = await autoSync({} as any, { userId: "testUser" });
    expect(mock).toHaveBeenCalledWith(expect.any(Object), "testUser");
    expect(result).toEqual({ success: true, userId: "testUser" });
    mock.mockRestore();
  });
});
