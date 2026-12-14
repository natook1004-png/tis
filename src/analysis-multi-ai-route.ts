import type { RuntimeEnv } from "./env.js";
import { loadDailyBars } from "./market/router.js";
import { normalizeBars } from "./analysis/bars.js";
import { analyzeMultiAi } from "./analysis/multi-ai.js";

export async function multiAiAnalysisRoute(env: RuntimeEnv, url: URL, body?: Record<string, unknown>) {
  const symbol = String(url.searchParams.get("symbol") ?? body?.symbol ?? "").trim().toUpperCase();
  if (!symbol) {
    return {
      quality: "UNMEASURED" as const,
      missing: ["SYMBOL_REQUIRED"],
      analysis: null,
      orderPlaced: false as const,
    };
  }

  let bars = Array.isArray(body?.bars) ? normalizeBars(body.bars).bars : [];
  if (!bars.length) {
    const loaded = await loadDailyBars(env, symbol, { refresh: url.searchParams.get("refresh") === "1" });
    bars = loaded.bars;
  }

  const issueScore = typeof body?.issueScore === "number" ? body.issueScore : undefined;
  const analysis = analyzeMultiAi(symbol, bars, { issueScore });

  return {
    ok: true,
    symbol,
    analysis,
    orderPlaced: false as const,
  };
}
