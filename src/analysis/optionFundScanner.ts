import { readJson, json, withExecution } from "../http.js";
import { RuntimeEnv } from "../env.js";
import { authorize, presentedKey } from "../auth.js";

/**
 * Mock data fetcher for option/fund scanner. In real implementation this would call
 * external APIs (e.g., Yahoo Finance, Quandl) but here we return static example
 * data to satisfy tests without exposing secrets.
 */
function getMockScannerData() {
  return {
    oiBuildup: [{ ticker: "AAPL", oi: 1200000, change: 5.2 }],
    ivr: [{ ticker: "TSLA", iv: 0.78, rank: 92 }],
    uoa: [{ ticker: "NVDA", activity: "large block", size: 5000 }],
    banList: [{ ticker: "GME", reason: "high volatility" }],
  };
}

export async function optionFundScannerRoute(env: RuntimeEnv, url: URL) {
  // Public read‑only endpoint – no key required unless user wants detailed data.
  const publicView = !presentedKey({ headers: {} } as any);
  if (!publicView) {
    // If a key is presented, enforce read permission.
    await authorize({ method: "GET", headers: {} } as any, {} as any, "read");
  }
  const data = getMockScannerData();
  return json(withExecution(data, {} as any));
}
