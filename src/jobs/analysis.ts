import type { RuntimeEnv } from "../env.js";
import { symbolList } from "../env.js";
import { logError } from "../log.js";
import { loadDailyBars } from "../market/router.js";
import { refreshMacroCache } from "../macro/panel.js";
import { evaluateMaturedSignals } from "../signals/book.js";

/** Manual runs share this window so repeated clicks do not restamp FRED and price feeds. */
export const ANALYSIS_RUN_COOLDOWN_MS = 5 * 60 * 1000;
const ANALYSIS_RUN_COOLDOWN_KEY = "analysis:run:cooldown";

export type AnalysisJobResult = { macro: boolean; signalsUpdated: number; warmed: number };
export type AnalysisJob = (env: RuntimeEnv) => Promise<AnalysisJobResult>;

export type AnalysisOnlySuccess = {
  ok: true;
  analysisOnly: true;
  ordersAttempted: 0;
  orderPlaced: false;
  macro: boolean;
  signalsUpdated: number;
  warmed: number;
  finishedAt: string;
  cooldownSec: number;
};

export type AnalysisOnlyCooldown = {
  ok: false;
  error: "ANALYSIS_COOLDOWN";
  retryAfterSec: number;
  messageKo: string;
  analysisOnly: true;
  ordersAttempted: 0;
  orderPlaced: false;
};

/** Analysis cache refresh only. This job does not construct a broker or place orders. */
export async function runAnalysisCron(env: RuntimeEnv, fetchImpl: typeof fetch = fetch, loadBars?: (symbol: string) => Promise<import("../analysis/bars.js").Bar[]>): Promise<AnalysisJobResult> {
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

/**
 * On-demand entry for the weekday analysis job.
 * Calls `runAnalysisCron` only. There is no broker argument and no order path.
 */
export async function runAnalysisOnly(env: RuntimeEnv, nowMs: number, run: AnalysisJob = runAnalysisCron): Promise<AnalysisOnlySuccess | AnalysisOnlyCooldown> {
  const slot = await reserveAnalysisRun(env.TIS_CACHE, nowMs);
  if (!slot.allowed) {
    return {
      ok: false,
      error: "ANALYSIS_COOLDOWN",
      retryAfterSec: slot.retryAfterSec,
      messageKo: cooldownMessage(slot.retryAfterSec),
      analysisOnly: true,
      ordersAttempted: 0,
      orderPlaced: false,
    };
  }
  const result = await run(env);
  return {
    ok: true,
    analysisOnly: true,
    ordersAttempted: 0,
    orderPlaced: false,
    macro: result.macro,
    signalsUpdated: result.signalsUpdated,
    warmed: result.warmed,
    finishedAt: new Date(nowMs).toISOString(),
    cooldownSec: ANALYSIS_RUN_COOLDOWN_MS / 1000,
  };
}

export async function reserveAnalysisRun(cache: KVNamespace, nowMs: number): Promise<{ allowed: true } | { allowed: false; retryAfterSec: number }> {
  const raw = await cache.get(ANALYSIS_RUN_COOLDOWN_KEY);
  const started = raw === null ? Number.NaN : Number(raw);
  if (Number.isFinite(started)) {
    const elapsed = nowMs - started;
    if (elapsed >= 0 && elapsed < ANALYSIS_RUN_COOLDOWN_MS) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((ANALYSIS_RUN_COOLDOWN_MS - elapsed) / 1000)) };
    }
  }
  await cache.put(ANALYSIS_RUN_COOLDOWN_KEY, String(nowMs));
  return { allowed: true };
}

function cooldownMessage(retryAfterSec: number): string {
  const minutes = Math.ceil(retryAfterSec / 60);
  if (minutes >= 2) return `잠시 뒤에 다시 실행할 수 있습니다. 약 ${minutes}분 남았습니다.`;
  return `잠시 뒤에 다시 실행할 수 있습니다. 약 ${retryAfterSec}초 남았습니다.`;
}
