import { describe, it, expect } from "vitest";
import { optionFundScannerRoute } from "../src/analysis/optionFundScanner.js";
import { mockEnv } from "./utils/mockEnv.js";

describe("optionFundScannerRoute", () => {
  it("returns mock scanner data", async () => {
    const env = mockEnv();
    const url = new URL("http://localhost/api/scan/option-fund");
    const resp = await optionFundScannerRoute(env, url);
    const json = await resp.json();
    expect(json).toHaveProperty("oiBuildup");
    expect(json).toHaveProperty("ivr");
    expect(json).toHaveProperty("uoa");
    expect(json).toHaveProperty("banList");
  });
});
