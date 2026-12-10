import { calculateAlphaEntry } from "./analysis/alpha.js";
import { normalizeBars, type Bar } from "./analysis/bars.js";
import { analyzeLeveragedDivergence, divergenceSummary } from "./analysis/divergence.js";
import { aggregateUnderlyingExposure, type HoldingInput } from "./analysis/exposure.js";
import { calculateLegacyTisScore } from "./analysis/legacy-score.js";
import { rulesDocument } from "./analysis/rules.js";
import { backtest256Reversal, scan256Reversal } from "./analysis/reversal.js";
import { indicatorsFromBars, scoreSurge, screenConditions } from "./analysis/surge.js";
import { analyzeTradePatterns } from "./analysis/trade-pattern.js";
import { authorize, HttpError, presentedKey } from "./auth.js";
import { runtimeEnv, type RuntimeEnv } from "./env.js";
import { listPaperDaily } from "./jobs/paper-daily.js";
import { listPaperTrades } from "./paper/ledger.js";
import { paperAnalytics } from "./paper/analytics.js";
import { asRecord, errorResponse, json, readJson, withExecution } from "./http.js";
import { logError } from "./log.js";
import { loadDailyBars } from "./market/router.js";
import { createKiwoomBroker } from "./trading/kiwoom.js";
import { createCryptoPaperBroker, routeCryptoPaper } from "./trading/crypto-paper.js";
import { marketOfSymbol } from "./trading/hours.js";
import { divergenceAutoTradeEnabled, executionState } from "./trading/mode.js";
import { listAudit, readHalt } from "./trading/store.js";
import { runAutoTrade } from "./trading/strategy.js";
import { setKillSwitch, submitOrder, type OrderRequest } from "./trading/service.js";
import type { Broker, OrderSide, OrderType } from "./trading/types.js";
import { dashboardResponse } from "./dashboard.js";
import { analyzeElliott } from "./analysis/elliott.js";
import { elliottPageResponse } from "./elliott-page.js";
import { runAnalysisOnly, type AnalysisJob } from "./jobs/analysis.js";
import { readMacroCache, refreshMacroCache } from "./macro/panel.js";
import { listJournal, journalView, parseMarks, recordJournalEntrySafely, updateJournalNote } from "./journal/store.js";
import { journalStats } from "./journal/pnl.js";
import { listSignals, recordSignals, signalStats } from "./signals/book.js";
import { cardsFromEvaluation } from "./signals/why.js";
import { latestCompares, lensBacktest, lensCompare, lensScan, listLensSignals } from "./lens/route.js";
import { lensPageResponse } from "./lens/page.js";

const SCAN_CAP = 20;

/** 키 없이 보는 GET 경로. 모두 읽기 전용이며 주문·저장을 하지 않는다. */
export const PUBLIC_READ_PATHS = new Set([
  "/api/macro",
  "/api/signals/stats",
  "/api/signals/recent",
  "/api/journal",
  "/api/journal/stats",
  "/api/paper/trades",
  "/api/paper/daily",
  "/api/paper/stats",
  "/api/lens/signals",
  "/api/analysis/trade-pattern",
]);

/** 공개 보기에서는 실거래(live) 줄을 뺀다. */
function publicRows<T extends { mode?: string }>(rows: T[], publicView: boolean): T[] {
  return publicView ? rows.filter((row) => row.mode !== "live") : rows;
}

export async function handleRequest(request: Request, rawEnv: Env, deps: { broker?: Broker; now?: Date; runAnalysis?: AnalysisJob } = {}): Promise<Response> {
  const env = runtimeEnv(rawEnv);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";
  try {
    const execution = executionState(env, await readHalt(env));
    if (request.method === "GET" && (path === "/" || path === "/dashboard")) return dashboardResponse();
    if (request.method === "GET" && path === "/elliott") return elliottPageResponse();
    if (request.method === "GET" && path === "/health") {
      return json({ ok: true, service: "tis", ...execution });
    }
    if (path.startsWith("/api/trade")) {
      await authorize(request, rawEnv, "trade");
      return await tradeRoute(request, env, path, execution, deps);
    }
    if (request.method === "GET" && path === "/api/elliott") {
      let refresh = false;
      if (url.searchParams.get("refresh") === "1" && presentedKey(request)) {
        await authorize(request, rawEnv, "read");
        refresh = true;
      }
      return json(withExecution(await elliottRoute(env, url, refresh), execution));
    }
    if (request.method === "GET" && path === "/lens") return lensPageResponse();
    if (request.method === "GET" && path === "/api/lens") return json(withExecution(await lensScan(env.TIS_CACHE, url), execution));
    if (request.method === "GET" && path === "/api/lens/compare") {
      return json(withExecution(await lensCompare(env.TIS_CACHE, env, url, url.searchParams.get("ai") !== "0", { aiBudgetPerDay: 80 }), execution));
    }
    if (request.method === "GET" && path === "/api/lens/compare/latest") return json(withExecution(await latestCompares(env.TIS_CACHE), execution));
    if (request.method === "GET" && path === "/api/lens/backtest") return json(withExecution(await lensBacktest(env.TIS_CACHE, url), execution));
    
    const publicView = request.method === "GET" && PUBLIC_READ_PATHS.has(path) && !presentedKey(request);
    if (path.startsWith("/api/") && !publicView) await authorize(request, rawEnv, "read");
    if (request.method === "GET" && path === "/api/lens/signals") {
      const limit = Number(url.searchParams.get("limit") ?? "50");
      const signals = await listLensSignals(env.TIS_CACHE, Number.isFinite(limit) ? limit : 50);
      return json(withExecution({ signals, count: signals.length, mode: "paper", orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/analysis/trade-pattern") {
      const paper = await listPaperTrades(env, 100);
      const analysis = analyzeTradePatterns(paper.trades as any);
      return json(withExecution({ ok: true, analysis, mode: "paper", orderPlaced: false }, execution));
    }
    if (request.method === "POST" && path === "/api/analysis/trade-pattern") {
      const body = asRecord(await readJson(request));
      const trades = Array.isArray(body.trades) ? body.trades : [];
      const analysis = analyzeTradePatterns(trades);
      return json(withExecution({ ok: true, analysis, orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/tis5/rules") {
      return json(withExecution({
        ...rulesDocument(),
        strategy: {
          enabled: env.STRATEGY_ENABLED === "true",
          reversal256: env.STRATEGY_256 === "true",
          alpha: env.STRATEGY_ALPHA === "true",
          divergence: divergenceAutoTradeEnabled(env),
        },
      }, execution));
    }
    if (request.method === "GET" && path === "/api/summary") return json(await readSummary(env, url, execution));
    if (request.method === "POST" && path === "/api/tis5/evaluate") return json(withExecution(await evaluate(env, asRecord(await readJson(request))), execution));
    if (request.method === "POST" && path === "/api/tis5/portfolio/exposure") {
      const body = asRecord(await readJson(request));
      const holdings = Array.isArray(body.holdings) ? (body.holdings as HoldingInput[]) : [];
      const expected = typeof body.expectedHoldings === "number" ? body.expectedHoldings : undefined;
      return json(withExecution(aggregateUnderlyingExposure(holdings, expected === undefined ? {} : { expectedHoldings: expected }), execution));
    }
    if (request.method === "POST" && path === "/api/scan/256") return json(withExecution(await scan256(env, asRecord(await readJson(request))), execution));
    if (request.method === "POST" && path === "/api/scan/256/backtest") {
      const body = asRecord(await readJson(request));
      const normalized = normalizeBars(body.bars ?? []);
      if (normalized.error) return json(withExecution({ ready: false, quality: "UNMEASURED", missing: [normalized.error] }, execution));
      const backtest = backtest256Reversal(normalized.bars.slice(0, 800), { splitAdjusted: body.splitAdjusted === true });
      if (body.recordJournal === true) {
        const ticker = String(body.symbol ?? body.ticker ?? "").toUpperCase();
        for (const hit of backtest.hits) {
          const exitPrice = hit.forwardPct === null || !(hit.close > 0) ? null : hit.close * (1 + hit.forwardPct / 100);
          await recordJournalEntrySafely(env, {
            ticker: ticker || "BACKTEST",
            side: "buy",
            quantity: 1,
            price: hit.close,
            time: `${hit.date}T00:00:00.000Z`,
            mode: "backtest",
            status: "intent",
            signalId: null,
            whySummaryKo: hit.signal,
            strategy: hit.signal,
            orderId: null,
            fillPrice: null,
            fillQuantity: null,
            fillTime: null,
            exitPrice,
          });
        }
      }
      return json(withExecution({ ...backtest, orderPlaced: false }, execution));
    }
    if (request.method === "POST" && path === "/api/analysis/leveraged-divergence") {
      return json(withExecution(await divergenceRoute(env, asRecord(await readJson(request))), execution));
    }
    if (request.method === "POST" && path === "/api/analysis/run") return await analysisRunResponse(env, execution, deps);
    if (request.method === "GET" && path === "/api/macro") return json(withExecution(await macroRoute(env), execution));
    if (request.method === "GET" && path === "/api/signals/stats") return json(withExecution(await signalStats(env), execution));
    if (request.method === "GET" && path === "/api/signals/recent") {
      const limit = Number(url.searchParams.get("limit") ?? "30");
      const signals = await listSignals(env, Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 30);
      return json(withExecution({ signals, orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/journal/stats") {
      const rows = publicRows(journalView(await listJournal(env, 500), parseMarks(url.searchParams.get("marks"))), publicView);
      return json(withExecution(journalStats(rows), execution));
    }
    if (request.method === "GET" && path === "/api/paper/daily") {
      const limit = Number(url.searchParams.get("limit") ?? "30");
      const days = await listPaperDaily(env, Number.isFinite(limit) ? limit : 30);
      return json(withExecution({ days, count: days.length, orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/paper/trades") {
      const limit = Number(url.searchParams.get("limit") ?? "50");
      const view = await listPaperTrades(env, Number.isFinite(limit) ? limit : 50);
      return json(withExecution({ ...view, count: view.trades.length, mode: "paper", label: "모의", orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/paper/stats") {
      const stats = await paperAnalytics(env);
      return json(withExecution({ ...stats, mode: "paper", orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/journal") {
      const limit = Number(url.searchParams.get("limit") ?? "50");
      const rows = publicRows(journalView(await listJournal(env, Number.isFinite(limit) ? Math.min(limit, 200) : 50), parseMarks(url.searchParams.get("marks"))), publicView);
      return json(withExecution({ trades: rows, orderPlaced: false }, execution));
    }
    const noteMatch = path.match(/^\/api\/journal\/([^/]+)\/note$/);
    if (request.method === "POST" && noteMatch?.[1]) {
      await authorize(request, rawEnv, "trade");
      const updated = await updateJournalNote(env, decodeURIComponent(noteMatch[1]), asRecord(await readJson(request)));
      if (!updated) return json({ error: "NOT_FOUND", orderPlaced: false }, 404);
      return json({ trade: updated, orderPlaced: false, tradeExecution: execution.tradeExecution });
    }
    return json({ error: "NOT_FOUND", ...execution }, 404);
  } catch (error) {
    if (!(error instanceof HttpError)) logError({ message: "request failed", error: error instanceof Error ? error.message : "error", path });
    return errorResponse(error);
  }
}

async function tradeRoute(request: Request, env: RuntimeEnv, path: string, execution: any, deps: any): Promise<Response> {
  return json({ ok: true, path, ...execution });
}
async function elliottRoute(env: RuntimeEnv, url: URL, refresh: boolean) {
  return { ok: true, symbol: url.searchParams.get("symbol") ?? "SPY" };
}
async function analysisRunResponse(env: RuntimeEnv, execution: ReturnType<typeof executionState>, deps: { now?: Date; runAnalysis?: AnalysisJob }): Promise<Response> {
  const nowMs = (deps.now ?? new Date()).getTime();
  const outcome = await runAnalysisOnly(env, nowMs, deps.runAnalysis);
  const body = {
    ...outcome,
    ...execution,
    analysisOnly: true as const,
    ordersAttempted: 0 as const,
    orderPlaced: false as const,
  };
  if (!outcome.ok) {
    return json(body, 500);
  }
  return json(body);
}
async function readSummary(env: RuntimeEnv, url: URL, execution: any) {
  return { ok: true, summary: "TIS Summary", ...execution };
}
async function evaluate(env: RuntimeEnv, body: Record<string, any>) {
  return { ok: true, score: 0 };
}
async function scan256(env: RuntimeEnv, body: Record<string, any>) {
  const bars = Array.isArray(body.bars) ? body.bars : [];
  const normalized = normalizeBars(bars);
  if (normalized.error) return { ready: false, quality: "UNMEASURED", missing: [normalized.error] };
  return scan256Reversal(normalized.bars);
}
async function divergenceRoute(env: RuntimeEnv, body: Record<string, any>) {
  return analyzeLeveragedDivergence(body.symbol ?? "TQQQ", body.bars ?? []);
}
async function macroRoute(env: RuntimeEnv) {
  return readMacroCache(env.TIS_CACHE);
}
