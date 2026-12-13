import { describe, expect, it } from "vitest";
import { runPortfolioStressTest } from "../src/analysis/stress-test.js";

describe("runPortfolioStressTest", () => {
  it("returns UNMEASURED when holdings are empty", () => {
    const result = runPortfolioStressTest({ holdings: [] });
    expect(result.quality).toBe("UNMEASURED");
    expect(result.missing).toContain("HOLDINGS_REQUIRED");
  });

  it("calculates 30, 90, 365 day stress scenarios with 95% and 99% confidence intervals", () => {
    const result = runPortfolioStressTest({
      initialValue: 10000,
      holdings: [
        { symbol: "AAPL", weight: 0.6, dailyVolatility: 0.02, dailyReturn: 0.001 },
        { symbol: "MSFT", weight: 0.4, dailyVolatility: 0.015, dailyReturn: 0.0008 },
      ],
      simulations: 500,
    });

    expect(result.quality).toBe("MEASURED");
    expect(result.initialValue).toBe(10000);
    expect(result.horizons.days30.days).toBe(30);
    expect(result.horizons.days90.days).toBe(90);
    expect(result.horizons.days365.days).toBe(365);

    expect(result.horizons.days30.confidence95.lower).toBeLessThanOrEqual(result.horizons.days30.confidence95.upper);
    expect(result.horizons.days30.confidence99.lower).toBeLessThanOrEqual(result.horizons.days30.confidence95.lower);
    expect(result.horizons.days30.confidence95.varAmount).toBeGreaterThanOrEqual(0);
    expect(result.horizons.days30.confidence99.varAmount).toBeGreaterThanOrEqual(result.horizons.days30.confidence95.varAmount);
  });
});
