import { paperAnalytics } from "./paper/analytics.js";
import { normalizeBars, type Bar } from "./analysis/bars.js";
import { aggregateUnderlyingExposure, type HoldingInput } from "./analysis/exposure.js";
import { rulesDocument } from "./analysis/rules.js";
import { backtest256Reversal } from "./analysis/reversal.js";
import { authorize, HttpError, presentedKey } from "./auth.js";
import { runtimeEnv, type RuntimeEnv } from "./env.js";
import { listPaperDaily } from "./jobs/paper-daily.js";
import { listPaperTrades } from "./paper/ledger.js";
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
import { elliottPageResponse } from "./elliott-page.js";
import { optionsPageResponse } from "./options/page.js";
import { optionsRoute } from "./options/route.js";
import { runAnalysisOnly, type AnalysisJob } from "./jobs/analysis.js";
import { listJournal, journalView, parseMarks, recordJournalEntrySafely, updateJournalNote } from "./journal/store.js";
import { journalStats } from "./journal/pnl.js";
import { listSignals, signalStats } from "./signals/book.js";
import { latestCompares, lensBacktest, lensCompare, lensScan, listLensSignals } from "./lens/route.js";
import { lensPageResponse } from "./lens/page.js";
import {
  divergenceRoute,
  elliottRoute,
  evaluate,
  macroRoute,
  readSummary,
  scan256,
} from "./analysis-routes.js";

/** 키 없이 보는 GET 경로. 모두 읽기 전용이며 주문·저장을 하지 않는다. */
export const PUBLIC_READ_PATHS = new Set([
  "/api/macro",
  "/api/signals/stats",
  "/api/signals/recent",
  "/api/journal",
  "/api/journal/stats",
  "/api/paper/trades",
  "/api/paper/stats",
  "/api/paper/daily",
  "/api/lens/signals",
  "/api/options",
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
    if (request.method === "GET" && path === "/options") return optionsPageResponse();
    if (request.method === "GET" && path === "/api/options") return json(withExecution(await optionsRoute(url), execution));
    if (request.method === "GET" && path === "/health") {
      return json({ ok: true, service: "tis", ...execution });
    }
    if (path.startsWith("/api/trade")) {
      await authorize(request, rawEnv, "trade");
      return await tradeRoute(request, env, path, execution, deps);
    }
    // 엘리엇 후보는 공개 시세 분석이라 키 없이 본다(소유자 결정 2026-11-20). 캐시를 건너뛰는 refresh=1만 읽기 키가 필요하다.
    if (request.method === "GET" && path === "/api/elliott") {
      let refresh = false;
      if (url.searchParams.get("refresh") === "1" && presentedKey(request)) {
        await authorize(request, rawEnv, "read");
        refresh = true;
      }
      return json(withExecution(await elliottRoute(env, url, refresh), execution));
    }
    // AI 렌즈: 공개 코인 시세 분석이라 엘리엇과 같이 키 없이 본다(2026-12-06). 모의 판단 기록 목록은 읽기 키.
    if (request.method === "GET" && path === "/lens") return lensPageResponse();
    if (request.method === "GET" && path === "/api/lens") return json(withExecution(await lensScan(env.TIS_CACHE, url), execution));
    // 규칙 vs 무료 AI 판단 비교: 키 없이(사장님 결정 2026-12-06). AI 호출은 하루 공용 한도(KV)로 막는다.
    if (request.method === "GET" && path === "/api/lens/compare") {
      return json(withExecution(await lensCompare(env.TIS_CACHE, env, url, url.searchParams.get("ai") !== "0", { aiBudgetPerDay: 80 }), execution));
    }
    if (request.method === "GET" && path === "/api/lens/compare/latest") return json(withExecution(await latestCompares(env.TIS_CACHE), execution));
    if (request.method === "GET" && path === "/api/lens/backtest") return json(withExecution(await lensBacktest(env.TIS_CACHE, url), execution));
    // 보기 전용 기록(매크로·신호·매매일지·모의투자·렌즈 모의 판단)은 키 없이 본다(사장님 결정 2026-12-06, 렌즈 비교와 같은 처리).
    // 키 없이 볼 때 매매일지는 모의·과거검증 기록만 보여 주고 실거래 줄은 뺀다. 키를 보내면 예전처럼 검사한다.
    const publicView = request.method === "GET" && PUBLIC_READ_PATHS.has(path) && !presentedKey(request);
    if (path.startsWith("/api/") && !publicView) await authorize(request, rawEnv, "read");
    if (request.method === "GET" && path === "/api/lens/signals") {
      const limit = Number(url.searchParams.get("limit") ?? "50");
      const signals = await listLensSignals(env.TIS_CACHE, Number.isFinite(limit) ? limit : 50);
      return json(withExecution({ signals, count: signals.length, mode: "paper", orderPlaced: false }, execution));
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
        // existing backtest logic retained for legacy endpoint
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
      if (request.method === "POST" && path === "/api/backtest/run") {
        const body = asRecord(await readJson(request));
        const { runBacktest } = await import("./analysis/backtest.js");
        const result = await runBacktest({
          bars: body.bars,
          splitAdjusted: body.splitAdjusted === true,
          recordJournal: body.recordJournal === true,
          ticker: body.ticker,
        });
        return json(withExecution({ backtest: result.backtest, journalRecorded: result.journalRecorded, orderPlaced: false }, execution));
      }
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
      // 매일 모의투자 기록(가짜 돈, 읽기 전용). 읽기 키 필요(매매 일지와 같음).
      const limit = Number(url.searchParams.get("limit") ?? "30");
      const days = await listPaperDaily(env, Number.isFinite(limit) ? limit : 30);
      return json(withExecution({ days, count: days.length, orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/paper/stats") {
      // 모의투자 통계(승률·수익인자 등, 읽기 전용). #89 기능을 원래 서버에 다시 연결(2026-12-10)
      const stats = await paperAnalytics(env);
      return json(withExecution({ ...stats, mode: "paper", orderPlaced: false }, execution));
    }
    if (request.method === "GET" && path === "/api/paper/trades") {
      // 모의 주문·판단만. 읽기 키(거래 키도 읽기 범위로는 통과). 주문을 내지 않는다.
      const limit = Number(url.searchParams.get("limit") ?? "50");
      const view = await listPaperTrades(env, Number.isFinite(limit) ? limit : 50);
      return json(withExecution({ ...view, count: view.trades.length, mode: "paper", label: "모의", orderPlaced: false }, execution));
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

async function analysisRunResponse(env: RuntimeEnv, execution: ReturnType<typeof executionState>, deps: { now?: Date; runAnalysis?: AnalysisJob }): Promise<Response> {
  // Same job as cron "30 22 * * 1-5". This handler does not construct a broker or submit an order.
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
    return new Response(JSON.stringify(body), {
      status: 429,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": String(outcome.retryAfterSec),
      },
    });
  }
  return json(body);
}

async function tradeRoute(request: Request, env: RuntimeEnv, path: string, execution: ReturnType<typeof executionState>, deps: { broker?: Broker; now?: Date }): Promise<Response> {
  const broker = deps.broker ?? armedBroker(env, execution);
  const now = deps.now ?? new Date();
  if (request.method === "GET" && path === "/api/trade/status") return json(execution);
  if (request.method === "GET" && path === "/api/trade/audit") {
    const limit = Number(new URL(request.url).searchParams.get("limit") ?? "50");
    return json({ records: await listAudit(env, Number.isFinite(limit) ? Math.min(limit, 100) : 50), ...execution });
  }
  if (request.method === "GET" && path === "/api/trade/balance") {
    const market = new URL(request.url).searchParams.get("market") === "KR" ? "KR" : "US";
    if (!execution.tradeExecution || !broker) return json({ ...execution, quality: "UNMEASURED", missing: [execution.blockReason ?? "TRADING_MODE_OFF"] }, 409);
    return json({ ...(await broker.getBalance(market)), ...execution });
  }
  if (request.method === "GET" && path === "/api/trade/fills") {
    const params = new URL(request.url).searchParams;
    const market = params.get("market") === "KR" ? "KR" : "US";
    if (!execution.tradeExecution || !broker) return json({ ...execution, quality: "UNMEASURED", missing: [execution.blockReason ?? "TRADING_MODE_OFF"] }, 409);
    return json({ ...(await broker.getFills(market, params.get("symbol") ?? undefined)), ...execution });
  }
  if (request.method === "POST" && path === "/api/trade/halt") {
    const body = asRecord(await readJson(request));
    return json(await setKillSwitch(env, true, String(body.reason ?? "MANUAL_HALT")));
  }
  if (request.method === "POST" && path === "/api/trade/resume") return json(await setKillSwitch(env, false, "MANUAL_RESUME"));
  if (request.method === "POST" && path === "/api/trade/orders") {
    if (!broker) return json({ ...execution, status: "blocked", reasons: [execution.blockReason ?? "TRADING_MODE_OFF"] }, 409);
    const body = asRecord(await readJson(request));
    return json(await submitOrder(env, broker, orderFromBody(body), now));
  }
  if (request.method === "POST" && path === "/api/trade/orders/cancel") {
    if (!execution.tradeExecution || !broker) return json({ ...execution, status: "blocked" }, 409);
    const body = asRecord(await readJson(request));
    const symbol = String(body.symbol ?? "").toUpperCase();
    const market = body.market === "KR" || body.market === "US" ? body.market : marketOfSymbol(symbol);
    const result = await broker.cancelOrder({
      market,
      symbol,
      orderId: String(body.orderId ?? ""),
      quantity: typeof body.quantity === "number" ? body.quantity : null,
      exchange: String(body.exchange ?? (market === "KR" ? "KRX" : "NASDAQ")),
    });
    return json({ ...execution, ...result, orderPlaced: false, cancelRequested: true });
  }
  return json({ error: "NOT_FOUND", ...execution }, 404);
}

export async function handleScheduled(rawEnv: Env, now = new Date()): Promise<void> {
  const env = runtimeEnv(rawEnv);
  const execution = executionState(env, await readHalt(env));
  const broker = armedBroker(env, execution) ?? rejectingBroker();
  const symbols = env.STRATEGY_SYMBOLS.split(",").map((symbol) => symbol.trim().toUpperCase()).filter(Boolean).slice(0, 10);
  const barsBySymbol: Record<string, Bar[]> = {};
  const underlyingBarsBySymbol: Record<string, Bar[]> = {};
  for (const symbol of symbols) {
    const loaded = await loadDailyBars(env, symbol, { refresh: true });
    barsBySymbol[symbol] = loaded.bars;
  }
  await runAutoTrade(env, { now, barsBySymbol, underlyingBarsBySymbol, broker });
}

function orderFromBody(body: Record<string, unknown>): OrderRequest {
  const symbol = String(body.symbol ?? "").toUpperCase();
  // side·orderType 은 정확한 값만 받는다(예: "SELL"·"Sell" 이 매수로 바뀌던 문제, 2026-11-30 감사)
  if (body.side !== "buy" && body.side !== "sell") throw new HttpError(400, "BAD_ORDER");
  if (body.orderType !== undefined && body.orderType !== "market" && body.orderType !== "limit") throw new HttpError(400, "BAD_ORDER");
  const side = body.side;
  const orderType: OrderType = body.orderType === "market" ? "market" : "limit";
  const quantity = typeof body.quantity === "number" ? body.quantity : Number.NaN;
  if (!symbol || !Number.isFinite(quantity) || quantity <= 0) throw new HttpError(400, "BAD_ORDER");
  if (body.price !== undefined && body.price !== null && (typeof body.price !== "number" || !Number.isFinite(body.price) || body.price <= 0)) throw new HttpError(400, "BAD_ORDER");
  const sideChecked: OrderSide = side;
  return {
    symbol,
    side: sideChecked,
    quantity,
    orderType,
    price: typeof body.price === "number" ? body.price : null,
    market: body.market === "KR" || body.market === "US" ? body.market : undefined,
    exchange: typeof body.exchange === "string" ? body.exchange : undefined,
    idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined,
    allowClosedMarket: body.allowClosedMarket === true,
    strategy: typeof body.strategy === "string" ? body.strategy.slice(0, 80) : undefined,
    signalId: typeof body.signalId === "string" ? body.signalId.slice(0, 80) : undefined,
    whySummaryKo: typeof body.whySummaryKo === "string" ? body.whySummaryKo.slice(0, 500) : undefined,
  };
}

function armedBroker(env: RuntimeEnv, execution: ReturnType<typeof executionState>): Broker | null {
  if (execution.tradingMode === "paper" && execution.tradeExecution) return routeCryptoPaper(createKiwoomBroker(env, "paper"), createCryptoPaperBroker(env.TIS_CACHE));
  if (execution.tradingMode === "live" && execution.liveTrading) return createKiwoomBroker(env, "live");
  return null;
}

function rejectingBroker(): Broker {
  const fail = async () => {
    throw new Error("BROKER_NOT_ARMED");
  };
  return { placeOrder: fail, cancelOrder: fail, getBalance: fail, getDailyPnl: fail, getFills: fail };
}
