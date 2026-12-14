import { calculateAlphaEntry } from "./analysis/alpha.js";
import { normalizeBars } from "./analysis/bars.js";
import { analyzeLeveragedDivergence, divergenceSummary } from "./analysis/divergence.js";
import { analyzeElliott } from "./analysis/elliott.js";
import { calculateLegacyTisScore } from "./analysis/legacy-score.js";
import { scan256Reversal } from "./analysis/reversal.js";
import { indicatorsFromBars, scoreSurge, screenConditions } from "./analysis/surge.js";
import { selectIndicators } from "./analysis/selective.js";
import type { RuntimeEnv } from "./env.js";
import { readMacroCache, refreshMacroCache } from "./macro/panel.js";
import { loadDailyBars } from "./market/router.js";
import { recordSignals } from "./signals/book.js";
import { cardsFromEvaluation } from "./signals/why.js";
import { divergenceAutoTradeEnabled, executionState } from "./trading/mode.js";

const SCAN_CAP = 20;
const ELLIOTT_CHART_BARS = 520;

export async function evaluate(env: RuntimeEnv, body: Record<string, unknown>) {
  const symbol = String(body.symbol ?? body.ticker ?? body.underlyingSymbol ?? "").toUpperCase();
  let bars = normalizeBars(body.bars ?? []).bars;
  if (!bars.length && body.refresh === true && symbol) {
    const loaded = await loadDailyBars(env, symbol, { refresh: true, source: typeof body.source === "string" ? body.source : undefined });
    bars = loaded.bars;
    body.splitAdjusted = loaded.splitAdjusted;
  }
  const normalized = normalizeBars(bars);
  const legacy = calculateLegacyTisScore(body);
  const alpha = calculateAlphaEntry({ ...body, bars: normalized.bars });
  const reversal = scan256Reversal({ ...body, bars: normalized.bars });
  const indicators = indicatorsFromBars(normalized.bars);
  const selectedIndicators = selectIndicators(indicators, Array.isArray(body.selectedIndicators) ? body.selectedIndicators.map(String) : []);
  const surge = scoreSurge({
    ret1: indicators.ret1,
    ret5: indicators.ret5,
    ret20: indicators.ret20,
    volumeRatio: indicators.volumeRatio,
    rsi14: indicators.rsi14,
    ma20GapPct: indicators.ma20GapPct,
    issueScore: typeof body.issueScore === "number" ? body.issueScore : null,
  });
  const divergence = body.etfBars || body.underlyingBars
    ? analyzeLeveragedDivergence({
        symbol: body.symbol ?? symbol,
        underlyingSymbol: body.underlyingSymbol,
        leverageFactor: body.leverageFactor,
        etfBars: body.etfBars ?? bars,
        underlyingBars: body.underlyingBars,
        indexBars: body.indexBars,
      })
    : null;
  const summary = {
    symbol,
    generatedAt: new Date().toISOString(),
    legacyScore: { score: legacy.score, quality: legacy.quality },
    alpha: { status: alpha.status, score: alpha.score, quality: alpha.quality },
    reversal256: { signal: reversal.signal, quality: reversal.quality },
    leveragedDivergence: divergence ? divergenceSummary(divergence) : null,
    orderPlaced: false as const,
  };
  if (symbol) await env.TIS_CACHE.put(`summary:${symbol}`, JSON.stringify(summary));
  const why = cardsFromEvaluation({ ticker: symbol, bars: normalized.bars, legacy, reversal });
  const recorded = await recordSignals(env, why);
  return { symbol, legacy, alpha, reversal256: reversal, surge, indicators: selectedIndicators, screen: screenConditions(indicators), leveragedDivergence: divergence, why, recordedSignalIds: recorded.map((item) => item.id), summary, orderPlaced: false as const };
}

export async function divergenceRoute(env: RuntimeEnv, body: Record<string, unknown>) {
  const symbol = String(body.symbol ?? "").toUpperCase();
  let etfBars = body.etfBars;
  let underlyingBars = body.underlyingBars;
  if (body.refresh === true && symbol && !Array.isArray(etfBars)) {
    etfBars = (await loadDailyBars(env, symbol, { refresh: true })).bars;
    const pairSymbol = typeof body.underlyingSymbol === "string" ? body.underlyingSymbol : undefined;
    if (pairSymbol && !Array.isArray(underlyingBars)) underlyingBars = (await loadDailyBars(env, pairSymbol, { refresh: true })).bars;
  }
  const result = analyzeLeveragedDivergence({ ...body, symbol, etfBars, underlyingBars });
  if (symbol) {
    const existing = await env.TIS_CACHE.get(`summary:${symbol}`);
    const summary = existing ? (JSON.parse(existing) as Record<string, unknown>) : { symbol };
    summary.leveragedDivergence = divergenceSummary(result);
    summary.generatedAt = new Date().toISOString();
    summary.orderPlaced = false;
    await env.TIS_CACHE.put(`summary:${symbol}`, JSON.stringify(summary));
  }
  return { ...result, strategyDivergenceEnabled: divergenceAutoTradeEnabled(env), orderPlaced: false as const };
}

export async function scan256(env: RuntimeEnv, body: Record<string, unknown>) {
  const symbols = Array.isArray(body.symbols) ? body.symbols.map((symbol) => String(symbol).toUpperCase()).slice(0, SCAN_CAP) : [];
  if (!symbols.length) return { quality: "UNMEASURED", missing: ["SYMBOLS_REQUIRED"], results: [] };
  const provided = body.barsBySymbol && typeof body.barsBySymbol === "object" ? (body.barsBySymbol as Record<string, unknown>) : {};
  const results = [];
  for (const symbol of symbols) {
    let bars = normalizeBars(provided[symbol] ?? []).bars;
    if (!bars.length && body.refresh === true) bars = (await loadDailyBars(env, symbol, { refresh: true })).bars;
    const reversal = scan256Reversal({ bars, underlyingSymbol: symbol, splitAdjusted: body.splitAdjusted === true });
    const why = cardsFromEvaluation({ ticker: symbol, bars, legacy: emptyLegacy(), reversal });
    await recordSignals(env, why.filter((card) => card.type === "reversal256"));
    results.push({ symbol, ...reversal, why: why.find((card) => card.type === "reversal256") });
  }
  return { quality: results.every((result) => result.quality === "MEASURED") ? "MEASURED" : "PARTIAL", results, cappedAt: SCAN_CAP };
}

export async function readSummary(env: RuntimeEnv, url: URL, execution: ReturnType<typeof executionState>) {
  const symbols = (url.searchParams.get("symbols") ?? url.searchParams.get("symbol") ?? "")
    .split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, SCAN_CAP);
  if (!symbols.length) return { ...execution, quality: "UNMEASURED", missing: ["SYMBOL_REQUIRED"], summaries: [] };
  const summaries = [];
  for (const symbol of symbols) {
    const raw = await env.TIS_CACHE.get(`summary:${symbol}`);
    if (!raw) {
      summaries.push({ symbol, quality: "UNMEASURED", missing: ["NO_CACHED_EVALUATION"], leveragedDivergence: null, orderPlaced: false });
      continue;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    summaries.push({ ...parsed, ...execution, orderPlaced: false });
  }
  return { ...execution, summaries, orderPlaced: false as const };
}



// 엘리엇 파동 후보(보기 전용). 시세는 기존 일봉 캐시(6시간)를 쓰고, refresh=1일 때만 새로 받는다.
export async function elliottRoute(env: RuntimeEnv, url: URL, refresh: boolean) {
  const symbol = String(url.searchParams.get("symbol") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9.^=-]{1,16}$/.test(symbol)) return { symbol, quality: "UNMEASURED", missing: ["SYMBOL_REQUIRED"], bars: [], analysis: null, orderPlaced: false };
  const daysRaw = Number(url.searchParams.get("days") ?? "400");
  const days = Number.isFinite(daysRaw) ? Math.min(Math.max(Math.round(daysRaw), 90), 900) : 400;
  const loaded = await loadDailyBars(env, symbol, { refresh });
  const recent = loaded.bars.slice(-days);
  const analysis = analyzeElliott(recent);
  const offset = Math.max(recent.length - ELLIOTT_CHART_BARS, 0);
  return {
    symbol,
    source: loaded.source,
    asOf: loaded.asOf,
    splitAdjusted: loaded.splitAdjusted,
    quality: loaded.bars.length ? analysis.quality : "UNMEASURED",
    missing: [...loaded.missing, ...analysis.missing],
    days,
    barOffset: offset,
    bars: recent.slice(offset).map((bar) => [bar.date.slice(0, 10), bar.open, bar.high, bar.low, bar.close, bar.volume]),
    analysis,
    orderPlaced: false,
  };
}

export async function macroRoute(env: RuntimeEnv) {
  const cached = await readMacroCache(env);
  if (cached) return cached;
  return refreshMacroCache(env, fetch);
}

export async function stressTestRoute(body: Record<string, unknown>) {
  const initialValue = typeof body.initialValue === "number" ? body.initialValue : undefined;
  const holdings = Array.isArray(body.holdings) ? (body.holdings as import("./analysis/stress-test.js").PortfolioStressTestInput["holdings"]) : [];
  const simulations = typeof body.simulations === "number" ? body.simulations : undefined;
  const { runPortfolioStressTest } = await import("./analysis/stress-test.js");
  const result = runPortfolioStressTest({ initialValue, holdings, simulations });
  return { ...result, orderPlaced: false as const };
}

export { journalAutoRoute } from "./analysis-journal.js";
export { journalPerformanceRoute, calculateJournalPerformance } from "./analysis-journal-performance.js";

function emptyLegacy() {
  return {
    score: null,
    quality: "UNMEASURED" as const,
    componentScores: { comprehensiveV4: null, upsideV2: null, upsidePct: null, momentum: null, technical: null, macro: null },
    missing: ["NOT_REQUESTED"],
  };
}

export { createSession, validateSession, recordSessionError, getSessionErrorLogs } from "./analysis-session-log.js";
import { createSession as makeSession, recordSessionError as logErr } from "./analysis-session-log.js";

export async function sessionRoute(body: Record<string, unknown>) {
  const userId = String(body.userId ?? "anonymous");
  const session = makeSession(userId);
  return { ok: true, session, orderPlaced: false as const };
}

export async function logErrorRoute(body: Record<string, unknown>) {
  const message = String(body.message ?? "Unknown error");
  const sessionId = body.sessionId ? String(body.sessionId) : undefined;
  const path = body.path ? String(body.path) : undefined;
  const log = logErr(message, { sessionId, path });
  return { ok: true, log, orderPlaced: false as const };
}

