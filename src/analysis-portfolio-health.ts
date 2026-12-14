import { calculatePortfolioHealth, type PortfolioHoldingInput } from "./analysis/portfolio-health.js";

export async function portfolioHealthRoute(body: Record<string, unknown>) {
  const holdings = Array.isArray(body.holdings) ? (body.holdings as PortfolioHoldingInput[]) : [];
  const result = calculatePortfolioHealth(holdings);
  return { ...result, orderPlaced: false as const };
}
