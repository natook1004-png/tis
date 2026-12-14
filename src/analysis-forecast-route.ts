import { normalizeBars } from "./analysis/bars.js";
import { predictMarketTrend, type ForecastResult } from "./analysis/ai-market-forecast.js";
import type { RuntimeEnv } from "./env.js";
import { loadDailyBars } from "./market/router.js";

export async function marketForecastRoute(env: RuntimeEnv, url: URL): Promise<Record<string, unknown>> {
  const symbol = String(url.searchParams.get("symbol") ?? url.searchParams.get("ticker") ?? "SPY").trim().toUpperCase();
  const horizon = Number(url.searchParams.get("horizon") ?? "5");
  const horizonDays = Number.isFinite(horizon) ? Math.min(Math.max(Math.round(horizon), 1), 30) : 5;
  const refresh = url.searchParams.get("refresh") === "1";

  const loaded = await loadDailyBars(env, symbol, { refresh });
  const normalized = normalizeBars(loaded.bars);

  const forecast: ForecastResult = predictMarketTrend(symbol, normalized.bars, horizonDays);

  return {
    symbol,
    source: loaded.source,
    asOf: loaded.asOf,
    forecast,
    orderPlaced: false as const,
  };
}
