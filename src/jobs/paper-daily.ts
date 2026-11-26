// 매일 모의투자 기록 (2026-11-26, 소유자 요청 "모의투자 신호·손익이 매일 자동 축적").
// 하루 한 번(UTC 00:00 칸, 한국 09:00) 전날(UTC) 결과를 KV에 한 줄씩 쌓는다.
// 읽기만 한다: 브로커·거래소를 부르지 않고, 주문·장부를 바꾸지 않는다(orderPlaced: false).
// 코인 모의 장부는 src/trading/crypto-paper.ts가 쓰는 KV 키를 읽기만 한다(그 파일은 소유자 전용이라 고치지 않음).
import { normalizeBars, type Bar } from "../analysis/bars.js";
import { inspectMarketHealth, buildDailySummaryReport } from "../analysis/market-health.js";
import { summarizePaperPerformance } from "../analysis/paper-performance.js";
import { indicatorsFromBars } from "../analysis/surge.js";
import { symbolList, type RuntimeEnv } from "../env.js";
import { listJournal } from "../journal/store.js";
import { withPnl } from "../journal/pnl.js";
import { logError } from "../log.js";
import { round } from "../number.js";

export const PAPER_BOOK_KEY = "paper:crypto:book:v1";
export const DAILY_PREFIX = "paper:daily:v1:";
export const DAILY_INDEX_KEY = "paper:daily:v1:index";
const KEEP_DAYS = 400;

type Book = {
  cash: number;
  pos: Record<string, { qty: number; avg: number }>;
  realized: Record<string, number>;
  fills: { at: string; symbol: string; side: string; qty: number; price: number; orderId: string }[];
};

export type PaperDailySnapshot = {
  date: string;
  recordedAt: string;
  orderPlaced: false;
  book: {
    quality: "MEASURED" | "UNMEASURED";
    cash: number | null;
    costValue: number | null;
    markedValue: number | null;
    markQuality: "MEASURED" | "PARTIAL" | "UNMEASURED";
    realizedPnl: number | null;
    fillCount: number;
    positions: { symbol: string; qty: number; avg: number; mark: number | null }[];
  };
  journal: { intents: number; filled: number; blocked: number; rejected: number; uncertain: number };
  performance: ReturnType<typeof summarizePaperPerformance>;
  signals: { symbol: string; close: number | null; rsi14: number | null; ma20GapPct: number | null; ret1: number | null; asOf: string | null; dataHealthy: boolean; warnings: string[] }[];
  warnings: string[];
  summary: string;
};

export type BarsLoader = (symbol: string) => Promise<Bar[]>;

/** 스냅샷 날짜 = 실행 시각의 전날(UTC). 장부의 손익 키가 UTC 날짜라서 맞춘다. */
export function snapshotDate(now: Date): string {
  return new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function readBook(env: RuntimeEnv): Promise<Book | null> {
  try {
    const raw = await env.TIS_CACHE.get(PAPER_BOOK_KEY);
    return raw ? (JSON.parse(raw) as Book) : null;
  } catch {
    return null;
  }
}

export async function buildPaperDailySnapshot(env: RuntimeEnv, now: Date, loadBars: BarsLoader): Promise<PaperDailySnapshot> {
  const date = snapshotDate(now);
  const warnings: string[] = [];

  // 1) 신호: 관찰 종목의 마지막 일봉 지표와 자료 상태
  const symbols = symbolList(env.STRATEGY_SYMBOLS).slice(0, 10);
  const marks = new Map<string, number>();
  const signals: PaperDailySnapshot["signals"] = [];
  for (const symbol of symbols) {
    let bars: Bar[] = [];
    try {
      bars = normalizeBars(await loadBars(symbol)).bars;
    } catch (error) {
      warnings.push(`BARS_LOAD_FAILED:${symbol}`);
      logError({ message: "paper daily bars failed", symbol, error: error instanceof Error ? error.message : "error" });
    }
    const health = inspectMarketHealth({ nowIso: now.toISOString(), bars });
    const ind = indicatorsFromBars(bars);
    const last = bars[bars.length - 1];
    if (last && Number.isFinite(last.close)) marks.set(symbol, last.close);
    if (!bars.length) warnings.push(`NO_BARS:${symbol}`);
    signals.push({
      symbol,
      close: last ? last.close : null,
      rsi14: ind.rsi14,
      ma20GapPct: ind.ma20GapPct,
      ret1: ind.ret1,
      asOf: ind.asOf,
      dataHealthy: health.ok ? health.dataHealthy && bars.length > 0 : false,
      warnings: health.ok ? health.warnings : ["INVALID_TIMESTAMP"],
    });
  }

  // 2) 코인 모의 장부 (가짜 돈). 없으면 0이 아니라 측정 안 됨.
  const book = await readBook(env);
  let bookPart: PaperDailySnapshot["book"];
  if (!book) {
    warnings.push("PAPER_BOOK_MISSING");
    bookPart = { quality: "UNMEASURED", cash: null, costValue: null, markedValue: null, markQuality: "UNMEASURED", realizedPnl: null, fillCount: 0, positions: [] };
  } else {
    const positions = Object.entries(book.pos ?? {}).map(([symbol, p]) => ({ symbol, qty: p.qty, avg: p.avg, mark: marks.get(symbol) ?? null }));
    const costValue = book.cash + positions.reduce((s, p) => s + p.qty * p.avg, 0);
    const unmarked = positions.filter((p) => p.mark === null).length;
    const markedValue = book.cash + positions.reduce((s, p) => s + p.qty * (p.mark ?? p.avg), 0);
    bookPart = {
      quality: "MEASURED",
      cash: round(book.cash),
      costValue: round(costValue),
      markedValue: round(markedValue),
      markQuality: positions.length === 0 || unmarked === 0 ? "MEASURED" : unmarked === positions.length ? "UNMEASURED" : "PARTIAL",
      realizedPnl: round(book.realized?.[date] ?? 0),
      fillCount: (book.fills ?? []).filter((f) => String(f.at).slice(0, 10) === date).length,
      positions,
    };
    if (bookPart.markQuality !== "MEASURED") warnings.push("POSITION_MARK_MISSING");
  }

  // 3) 매매 일지: 그날 기록 수, 누적 성과(모의매매 청산분만)
  const journal = { intents: 0, filled: 0, blocked: 0, rejected: 0, uncertain: 0 };
  let performance = summarizePaperPerformance([]);
  try {
    const entries = (await listJournal(env, 500)).filter((e) => e.mode === "paper");
    for (const e of entries) {
      if (String(e.time).slice(0, 10) !== date) continue;
      if (e.status === "intent") journal.intents += 1;
      else journal[e.status] += 1;
    }
    const closed = withPnl(entries)
      .filter((r) => r.side === "sell" && r.realizedPnl !== null && r.pnlQuality === "MEASURED" && String(r.time).slice(0, 10) <= date)
      .sort((a, b) => String(a.time).localeCompare(String(b.time)))
      .map((r) => ({ pnl: r.realizedPnl, time: r.time }));
    performance = summarizePaperPerformance(closed);
  } catch (error) {
    warnings.push("JOURNAL_READ_FAILED");
    logError({ message: "paper daily journal failed", error: error instanceof Error ? error.message : "error" });
  }

  const allWarnings = [...warnings, ...signals.flatMap((s) => s.warnings.map((w) => `${s.symbol}:${w}`))];
  const report = buildDailySummaryReport({ kstDate: date, krxMarketStatus: "UTC_DAY", paperSummary: performance, warnings: allWarnings });
  return {
    date,
    recordedAt: now.toISOString(),
    orderPlaced: false,
    book: bookPart,
    journal,
    performance,
    signals,
    warnings: allWarnings,
    summary: report.markdown,
  };
}

/** 하루 한 번만 쓴다. 이미 그날 기록이 있으면 건너뛴다(중복 방지). */
export async function runPaperDailySnapshot(env: RuntimeEnv, now: Date, loadBars: BarsLoader): Promise<{ written: boolean; date: string }> {
  const date = snapshotDate(now);
  const key = DAILY_PREFIX + date;
  if (await env.TIS_CACHE.get(key)) return { written: false, date };
  const snapshot = await buildPaperDailySnapshot(env, now, loadBars);
  await env.TIS_CACHE.put(key, JSON.stringify(snapshot));
  let index: string[] = [];
  try {
    index = JSON.parse((await env.TIS_CACHE.get(DAILY_INDEX_KEY)) ?? "[]") as string[];
  } catch {
    index = [];
  }
  index = [date, ...index.filter((d) => d !== date)].sort().reverse().slice(0, KEEP_DAYS);
  await env.TIS_CACHE.put(DAILY_INDEX_KEY, JSON.stringify(index));
  return { written: true, date };
}

export async function listPaperDaily(env: RuntimeEnv, limit: number): Promise<PaperDailySnapshot[]> {
  let index: string[] = [];
  try {
    index = JSON.parse((await env.TIS_CACHE.get(DAILY_INDEX_KEY)) ?? "[]") as string[];
  } catch {
    index = [];
  }
  const out: PaperDailySnapshot[] = [];
  for (const date of index.slice(0, Math.max(1, Math.min(limit, 120)))) {
    const raw = await env.TIS_CACHE.get(DAILY_PREFIX + date);
    if (raw) out.push(JSON.parse(raw) as PaperDailySnapshot);
  }
  return out;
}
