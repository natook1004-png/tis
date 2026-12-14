import { type RuntimeEnv } from "./env.js";
import { normalizeBars } from "./analysis/bars.js";
import { loadDailyBars } from "./market/router.js";
import { analyzeChartPatterns } from "./analysis/chart-patterns.js";

export async function chartPatternRoute(
  env: RuntimeEnv,
  input: { symbol?: string; ticker?: string; bars?: unknown[]; refresh?: boolean; days?: number }
) {
  const symbol = String(input.symbol ?? input.ticker ?? "").trim().toUpperCase();
  let bars: import("./analysis/bars.js").Bar[] = [];
  let missing: string[] = [];
  let splitAdjusted: boolean | null = null;
  let source: string | null = null;

  if (Array.isArray(input.bars) && input.bars.length > 0) {
    const normalized = normalizeBars(input.bars);
    if (normalized.error) {
      return {
        symbol: symbol || null,
        quality: "UNMEASURED" as const,
        missing: [normalized.error],
        patterns: [],
        primaryPattern: null,
        extrema: [],
        summary: { dominantBias: "neutral" as const, confidence: null, patternCount: 0 },
        orderPlaced: false as const,
      };
    }
    bars = normalized.bars;
  } else if (symbol) {
    const loaded = await loadDailyBars(env, symbol, { refresh: input.refresh === true });
    bars = loaded.bars;
    splitAdjusted = loaded.splitAdjusted;
    source = loaded.source;
    missing = [...loaded.missing];
  } else {
    return {
      symbol: null,
      quality: "UNMEASURED" as const,
      missing: ["SYMBOL_OR_BARS_REQUIRED"],
      patterns: [],
      primaryPattern: null,
      extrema: [],
      summary: { dominantBias: "neutral" as const, confidence: null, patternCount: 0 },
      orderPlaced: false as const,
    };
  }

  const days = typeof input.days === "number" && input.days > 0 ? input.days : 200;
  const targetBars = bars.slice(-days);
  const analysis = analyzeChartPatterns(targetBars);

  return {
    symbol: symbol || null,
    source,
    splitAdjusted,
    ...analysis,
    missing: [...missing, ...analysis.missing],
    orderPlaced: false as const,
  };
}
