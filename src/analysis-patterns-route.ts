import type { RuntimeEnv } from "./env.js";
import { normalizeBars } from "./analysis/bars.js";
import { loadDailyBars } from "./market/router.js";
import { detectChartPatterns } from "./analysis/chart-patterns.js";

export async function patternAnalysisRoute(
  env: RuntimeEnv,
  options: { url?: URL; body?: Record<string, unknown> }
) {
  const url = options.url;
  const body = options.body ?? {};
  const symbol = String(body.symbol ?? body.ticker ?? url?.searchParams.get("symbol") ?? "").trim().toUpperCase();
  const refresh = body.refresh === true || url?.searchParams.get("refresh") === "1";

  let bars = normalizeBars(body.bars ?? []).bars;
  let source = "body";
  let splitAdjusted: boolean | undefined = undefined;
  const missing: string[] = [];

  if (!bars.length && symbol) {
    const loaded = await loadDailyBars(env, symbol, { refresh });
    bars = loaded.bars;
    source = loaded.source;
    splitAdjusted = loaded.splitAdjusted;
    if (loaded.missing && loaded.missing.length) {
      missing.push(...loaded.missing);
    }
  }

  const result = detectChartPatterns(bars);

  return {
    symbol: symbol || null,
    source,
    splitAdjusted,
    quality: bars.length ? result.quality : "UNMEASURED",
    missing: Array.from(new Set([...missing, ...result.missing])),
    patterns: result.patterns,
    summary: result.summary,
    orderPlaced: false as const,
  };
}
