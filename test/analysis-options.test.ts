import { describe, expect, it } from "vitest";
import { optionsScanner } from "../src/analysis-options.js";
import { mockEnv } from "./utils/mock-env.js";

describe("optionsScanner", () => {
  it("returns empty results when no symbols provided", async () => {
    const env = mockEnv();
    const url = new URL("http://example.com/api/options/scanner");
    const res = await optionsScanner(env, url);
    expect(res.results).toEqual([]);
    expect(res).toHaveProperty("generatedAt");
  });

  it("parses symbols query param", async () => {
    const env = mockEnv();
    const url = new URL("http://example.com/api/options/scanner?symbols=AAPL,MSFT");
    const res = await optionsScanner(env, url);
    expect(res.results).toHaveLength(2);
    expect(res.results[0].symbol).toBe("AAPL");
    expect(res.results[1].symbol).toBe("MSFT");
  });
});
