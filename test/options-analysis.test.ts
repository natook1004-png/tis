import { describe, it, expect } from "vitest";
import { optionsAnalysisRoute } from "../src/options/analysis-route.js";
import { RuntimeEnv } from "../src/env.js";

describe("optionsAnalysisRoute", () => {
  it("returns deterministic stub data", async () => {
    const env = {} as unknown as RuntimeEnv;
    const url = new URL("http://localhost/api/options/analysis?ticker=AAPL&strike=150");
    const result = await optionsAnalysisRoute(env, url);
    expect(result.ticker).toBe("AAPL");
    expect(result.gamma?.gamma).toBeCloseTo(1.5); // 0.01 * 150
    expect(result.level1?.iv).toBe(0.2);
  });
});
