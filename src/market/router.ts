import type { RuntimeEnv } from "../env.js";
import { fetchNaverBars, fetchStooqBars, fetchWithFallback, sourceOrder, yahooCandidates, type QuoteSourceId } from "./fallback.js";
import { createKrxSource } from "./krx.js";
import { emptyMarketResult, type MarketDataResult, type MarketDataSource } from "./types.js";
import { createYahooSource } from "./yahoo.js";

const CACHE_TTL_SECONDS = 60 * 60 * 6;

export async function loadDailyBars(
  env: RuntimeEnv,
  symbol: string,
  options: { lookbackDays?: number; source?: string; refresh?: boolean } = {},
): Promise<MarketDataResult> {
  const lookbackDays = options.lookbackDays ?? 900;
  const cacheKey = `bars:v1:${symbol.toUpperCase()}:${options.source ?? "auto"}`;
  if (!options.refresh) {
    const cached = await readCache(env, cacheKey);
    if (cached) return cached;
  }
  const result = options.source === "stooq"
    ? await fetchStooqBars(symbol)
    : options.source === "naver"
      ? await fetchNaverBars(symbol)
      : options.source && options.source !== "auto"
        ? await selectSource(env, symbol, options.source).getDailyBars(symbol, lookbackDays)
        : await fetchWithFallback(symbol, sourceOrder(symbol).map((id) => ({ id, load: () => loadNamedSource(env, symbol, id, lookbackDays) })));
  if (result.bars.length) await writeCache(env, cacheKey, result);
  return result;
}

async function loadNamedSource(env: RuntimeEnv, symbol: string, id: QuoteSourceId, lookbackDays: number): Promise<MarketDataResult> {
  if (id === "stooq") return fetchStooqBars(symbol);
  if (id === "naver") return fetchNaverBars(symbol);
  const yahoo = createYahooSource(env.TIS_CACHE);
  let last = emptyMarketResult(symbol, "yahoo", ["NO_BARS"]);
  for (const candidate of yahooCandidates(symbol)) {
    last = await yahoo.getDailyBars(candidate, lookbackDays);
    if (last.bars.length) return { ...last, symbol };
  }
  return last;
}

function selectSource(env: RuntimeEnv, symbol: string, requested?: string): MarketDataSource {
  const krxKey = env.KRX_API_KEY?.trim() ?? "";
  const wantsKrx = requested === "krx" || (/^\d{6}$/.test(symbol) && requested !== "yahoo" && krxKey);
  if (wantsKrx) {
    if (!krxKey) return { id: "krx", getDailyBars: async () => emptyMarketResult(symbol, "krx", ["KRX_API_KEY_NOT_CONFIGURED"]) };
    return createKrxSource(krxKey);
  }
  return createYahooSource(env.TIS_CACHE);
}

async function readCache(env: RuntimeEnv, key: string): Promise<MarketDataResult | null> {
  try {
    const raw = await env.TIS_CACHE.get(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarketDataResult;
    if (!parsed || !Array.isArray(parsed.bars)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeCache(env: RuntimeEnv, key: string, result: MarketDataResult): Promise<void> {
  try {
    await env.TIS_CACHE.put(key, JSON.stringify(result), { expirationTtl: CACHE_TTL_SECONDS });
    await env.TIS_ARCHIVE?.put(`bars/${key}.json`, JSON.stringify(result));
  } catch {
    // Cache is an optimization. A failed write does not change the measured bars.
  }
}
