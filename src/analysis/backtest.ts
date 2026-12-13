import { normalizeBars } from "./bars.js";
import { backtest256Reversal } from "./reversal.js";
import type { Bar } from "./bars.js";

/**
 * Run a backtest on provided bar data.
 * Returns the reversal256 backtest result and optionally records journal entries.
 */
export async function runBacktest(params: {
  bars: unknown[];
  splitAdjusted?: boolean;
  recordJournal?: boolean;
  ticker?: string;
}): Promise<{
  backtest: ReturnType<typeof backtest256Reversal>;
  journalRecorded: number;
}> {
  const normalized = normalizeBars(params.bars ?? []);
  if (normalized.error) {
    throw new Error(`Invalid bars: ${normalized.error}`);
  }
  const backtest = backtest256Reversal(normalized.bars.slice(0, 800), {
    splitAdjusted: params.splitAdjusted === true,
  });
  let journalRecorded = 0;
  if (params.recordJournal) {
    // Import lazily to avoid circular deps in production builds.
    const { recordJournalEntrySafely } = await import("../journal/store.js");
    const ticker = String(params.ticker ?? "BACKTEST").toUpperCase();
    for (const hit of backtest.hits) {
      const exitPrice =
        hit.forwardPct === null || !(hit.close > 0)
          ? null
          : hit.close * (1 + hit.forwardPct / 100);
      await recordJournalEntrySafely(globalThis.env, {
        ticker,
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
      journalRecorded++;
    }
  }
  return { backtest, journalRecorded };
}
