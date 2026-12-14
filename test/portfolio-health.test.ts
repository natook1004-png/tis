import { describe, expect, it } from "vitest";
import { calculatePortfolioHealth } from "../src/analysis/portfolio-health.js";
import { portfolioHealthRoute } from "../src/analysis-portfolio-health.js";

describe("Portfolio Health Score", () => {
  it("returns UNMEASURED and zero score for empty portfolio", () => {
    const res = calculatePortfolioHealth([]);
    expect(res.score).toBe(0);
    expect(res.grade).toBe("POOR");
    expect(res.quality).toBe("UNMEASURED");
    expect(res.recommendations.length).toBeGreaterThan(0);
  });

  it("calculates high health score for well diversified portfolio", () => {
    const holdings = [
      { symbol: "AAPL", weight: 10, sector: "Technology", assetClass: "equity" },
      { symbol: "MSFT", weight: 10, sector: "Technology", assetClass: "equity" },
      { symbol: "GOOGL", weight: 10, sector: "Communication", assetClass: "equity" },
      { symbol: "JNJ", weight: 10, sector: "Healthcare", assetClass: "equity" },
      { symbol: "XOM", weight: 10, sector: "Energy", assetClass: "equity" },
      { symbol: "BND", weight: 25, sector: "Fixed Income", assetClass: "bond" },
      { symbol: "GLD", weight: 15, sector: "Commodities", assetClass: "commodity" },
      { symbol: "USO", weight: 10, sector: "Commodities", assetClass: "commodity" },
    ];

    const res = calculatePortfolioHealth(holdings);
    expect(res.score).toBeGreaterThanOrEqual(75);
    expect(["GOOD", "EXCELLENT"]).toContain(res.grade);
    expect(res.metrics.totalHoldings).toBe(8);
    expect(res.metrics.sectorCount).toBeGreaterThanOrEqual(4);
    expect(res.metrics.assetClassCount).toBeGreaterThanOrEqual(3);
    expect(res.quality).toBe("MEASURED");
  });

  it("flags high concentration risk when one stock dominates", () => {
    const holdings = [
      { symbol: "NVDA", weight: 80 },
      { symbol: "AMD", weight: 20 },
    ];

    const res = calculatePortfolioHealth(holdings);
    expect(res.components.concentrationRiskScore).toBeLessThan(50);
    expect(res.metrics.maxWeightPct).toBe(80);
    expect(res.recommendations.some((r) => r.includes("최대 비중"))).toBe(true);
    expect(res.recommendations.some((r) => r.includes("종목 수가 적습니다"))).toBe(true);
  });

  it("portfolioHealthRoute returns result with orderPlaced false", async () => {
    const res = await portfolioHealthRoute({
      holdings: [
        { symbol: "005930", weight: 50 },
        { symbol: "000660", weight: 50 },
      ],
    });
    expect(res.orderPlaced).toBe(false);
    expect(res.metrics.totalHoldings).toBe(2);
  });
});
