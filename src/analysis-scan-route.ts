import type { RuntimeEnv } from "./env.js";
import { normalizeBars } from "./analysis/bars.js";
import { loadDailyBars } from "./market/router.js";
import { evaluateMarketScanItem, type ScanPreset } from "./analysis/market-scan.js";

const DEFAULT_SYMBOLS = ["SPY", "QQQ", "AAPL", "NVDA", "MSFT", "AMZN", "TSLA"];

export async function marketScanRoute(env: RuntimeEnv, url: URL, body?: Record<string, unknown>) {
  const presetRaw = String(url.searchParams.get("preset") ?? body?.preset ?? "volume_surge").toLowerCase();
  const preset: ScanPreset = ["volume_surge", "oversold_rsi", "golden_cross", "strong_momentum"].includes(presetRaw)
    ? (presetRaw as ScanPreset)
    : "volume_surge";

  const symbolsParam = url.searchParams.get("symbols") ?? body?.symbols;
  let symbols: string[] = [];
  if (Array.isArray(symbolsParam)) {
    symbols = symbolsParam.map((s) => String(s).toUpperCase());
  } else if (typeof symbolsParam === "string" && symbolsParam.trim()) {
    symbols = symbolsParam.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  } else {
    symbols = DEFAULT_SYMBOLS;
  }
  symbols = symbols.slice(0, 25);

  const barsBySymbol = body?.barsBySymbol && typeof body.barsBySymbol === "object" ? (body.barsBySymbol as Record<string, unknown>) : {};
  const refresh = url.searchParams.get("refresh") === "1" || body?.refresh === true;

  const results = [];
  for (const symbol of symbols) {
    const rawBars = barsBySymbol[symbol];
    let bars = normalizeBars(Array.isArray(rawBars) ? rawBars : []).bars;
    if (!bars.length) {
      const loaded = await loadDailyBars(env, symbol, { refresh });
      bars = loaded.bars;
    }
    const item = evaluateMarketScanItem(symbol, bars, preset);
    results.push(item);
  }

  const matches = results.filter((r) => r.matched).sort((a, b) => b.score - a.score);

  return {
    preset,
    count: matches.length,
    total: results.length,
    matches,
    all: results,
    orderPlaced: false as const,
  };
}
