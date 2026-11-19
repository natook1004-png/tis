import type { RuntimeEnv } from "../env.js";
import { logError } from "../log.js";
import { refreshMacroCache } from "../macro/panel.js";
import { evaluateMaturedSignals } from "../signals/book.js";

/** Analysis cache refresh only. This job does not construct a broker or place orders. */
export async function runAnalysisCron(env: RuntimeEnv, fetchImpl: typeof fetch = fetch, loadBars?: (symbol: string) => Promise<import("../analysis/bars.js").Bar[]>): Promise<{ macro: boolean; signalsUpdated: number }> {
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
  return { macro, signalsUpdated: signals.updated };
}
