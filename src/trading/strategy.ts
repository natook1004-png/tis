import { calculateAlphaEntry } from "../analysis/alpha.js";
import type { Bar } from "../analysis/bars.js";
import { analyzeLeveragedDivergence, divergenceSummary } from "../analysis/divergence.js";
import { scan256Reversal } from "../analysis/reversal.js";
import { flag, symbolList, type RuntimeEnv } from "../env.js";
import { divergenceAutoTradeEnabled, divergenceSide, executionState } from "./mode.js";
import { marketOfSymbol, sessionStatus } from "./hours.js";
import { readHalt } from "./store.js";
import { submitOrder } from "./service.js";
import type { Broker } from "./types.js";

const CRON_SYMBOL_CAP = 10;

export async function runAutoTrade(
  env: RuntimeEnv,
  input: {
    now: Date;
    barsBySymbol: Record<string, Bar[]>;
    underlyingBarsBySymbol?: Record<string, Bar[]>;
    broker: Broker;
  },
) {
  const symbols = symbolList(env.STRATEGY_SYMBOLS).slice(0, CRON_SYMBOL_CAP);
  const execution = executionState(env, await readHalt(env));
  const summaries = [];
  const orders = [];
  for (const symbol of symbols) {
    const bars = input.barsBySymbol[symbol] ?? [];
    const underlyingBars = input.underlyingBarsBySymbol?.[symbol] ?? [];
    const reversal = scan256Reversal({ bars, underlyingSymbol: symbol, splitAdjusted: true, isLeveragedWrapper: false });
    const alpha = calculateAlphaEntry({ bars, underlyingSymbol: symbol, splitAdjusted: true });
    const divergence = underlyingBars.length
      ? analyzeLeveragedDivergence({ symbol, etfBars: bars, underlyingBars })
      : null;
    const summary = {
      symbol,
      generatedAt: input.now.toISOString(),
      reversal256: { signal: reversal.signal, quality: reversal.quality },
      alpha: { status: alpha.status, score: alpha.score, quality: alpha.quality },
      leveragedDivergence: divergence ? divergenceSummary(divergence) : null,
      orderPlaced: false as const,
    };
    summaries.push(summary);
    await env.TIS_CACHE.put(`summary:${symbol}`, JSON.stringify(summary));
    if (!flag(env.STRATEGY_ENABLED) || !execution.tradeExecution) continue;
    const session = sessionStatus(marketOfSymbol(symbol), input.now);
    if (!session.open || session.quality !== "MEASURED") continue;
    const signals: string[] = [];
    let side: "buy" | "sell" | null = null;
    if (flag(env.STRATEGY_256) && reversal.signal === "REVERSAL_CONFIRMED") {
      signals.push("256");
      side = "buy";
    }
    if (flag(env.STRATEGY_ALPHA) && (alpha.status === "STRONG_BUY_SETUP" || alpha.status === "BUY_CANDIDATE")) {
      signals.push("alpha");
      if (side && side !== "buy") signals.push("SIDE_CONFLICT");
      side = side ?? "buy";
    }
    if (divergence && divergenceAutoTradeEnabled(env)) {
      const flagged = divergence.latest?.flag === "ABNORMAL_GAP" || divergence.latest?.flag === "ABNORMAL_GAP_DURING_DROP";
      if (flagged) {
        const configuredSide = divergenceSide(env);
        signals.push("divergence");
        if (configuredSide && side && configuredSide !== side) signals.push("SIDE_CONFLICT");
        side = side ?? configuredSide;
      }
    }
    if (!signals.length || signals.includes("SIDE_CONFLICT") || !side) continue;
    const last = bars.at(-1);
    const result = await submitOrder(env, input.broker, {
      symbol,
      side,
      quantity: Number(env.STRATEGY_ORDER_QTY) || 1,
      orderType: env.STRATEGY_ORDER_TYPE === "market" ? "market" : "limit",
      price: last?.close ?? null,
      idempotencyKey: `auto:${session.sessionDate}:${symbol}:${side}`,
      strategy: signals.join("+"),
    }, input.now);
    orders.push({ symbol, signals, result });
  }
  return { execution, summaries, orders, divergenceConfigured: divergenceAutoTradeEnabled(env) };
}
