import type { RuntimeEnv } from "../env.js";
import { symbolList } from "../env.js";
import { logError } from "../log.js";
import { loadDailyBars } from "../market/router.js";
import { refreshMacroCache } from "../macro/panel.js";
import { evaluateMaturedSignals } from "../signals/book.js";

/** Analysis cache refresh only. This job does not construct a broker or place orders. */
export async function runAnalysisCron(env: RuntimeEnv, fetchImpl: typeof fetch = fetch, loadBars?: (symbol: string) => Promise<import("../analysis/bars.js").Bar[]>): Promise<{ macro: boolean; signalsUpdated: number; warmed: number }> {
  let macro = false;
  try {
    await refreshMacroCache(env, fetchImpl, loadBars);
    macro = true;
  } catch (error) {
    logError({ message: "macro refresh failed", error: error instanceof Error ? error.message : "error" });
  }
  const bars = loadBars ?? (async (symbol: string) => {
    const { createYahooSource } = await import("../market/yahoo.js");
    const result = await createYahooSource(env.TIS_CACHE, fetchImpl).getDailyBars(symbol, 400);
    return result.bars;
  });
  const signals = await evaluateMaturedSignals(env, bars);
  const watchlist = symbolList(env.STRATEGY_SYMBOLS).slice(0, 10);
  const symbols = watchlist.length ? watchlist : symbolList(env.TICKER_ALLOWLIST).slice(0, 10);
  let warmed = 0;
  for (const symbol of symbols) {
    try {
      if (loadBars) await loadBars(symbol);
      else await loadDailyBars(env, symbol, { refresh: true });
      warmed += 1;
    } catch (error) {
      logError({ message: "price cache warm failed", symbol, error: error instanceof Error ? error.message : "error" });
    }
  }
  return { macro, signalsUpdated: signals.updated, warmed };
}
