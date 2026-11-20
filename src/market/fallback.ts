import type { Bar } from "../analysis/bars.js";
import { finiteNumber } from "../number.js";
import { emptyMarketResult, type MarketDataResult } from "./types.js";

const TIMEOUT_MS = 8_000;

export type QuoteSourceId = "yahoo" | "stooq" | "naver";

export function sourceOrder(symbol: string): QuoteSourceId[] {
  return isKrSymbol(symbol) ? ["yahoo", "stooq", "naver"] : ["yahoo", "stooq"];
}

export function isKrSymbol(symbol: string): boolean {
  return /^\d{6}(\.(KS|KQ))?$/i.test(symbol.trim());
}

export function krCode(symbol: string): string | null {
  const match = /^(\d{6})(?:\.(KS|KQ))?$/i.exec(symbol.trim());
  return match?.[1] ?? null;
}

export function yahooCandidates(symbol: string): string[] {
  const code = krCode(symbol);
  if (!code) return [symbol.trim().toUpperCase()];
  if (/\.KQ$/i.test(symbol)) return [`${code}.KQ`];
  if (/\.KS$/i.test(symbol)) return [`${code}.KS`];
  return [`${code}.KS`];
}

export function stooqSymbol(symbol: string): string {
  const code = krCode(symbol);
  if (code) return `${code}.kr`;
  const upper = symbol.trim().toLowerCase();
  if (upper.includes(".")) return upper;
  return `${upper}.us`;
}

const SOURCE_TIMEOUT_MS = 10_000;
const TIMED_OUT = Symbol("timeout");

/** 소스 하나가 멈춰도 다음 소스로 넘어가게 한다(Grok 수정안, 2026-11-20). */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), ms);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export async function fetchWithFallback(
  symbol: string,
  loaders: { id: QuoteSourceId; load: () => Promise<MarketDataResult> }[],
): Promise<MarketDataResult & { sourcesTried: string[] }> {
  const sourcesTried: string[] = [];
  const missing: string[] = [];
  for (const loader of loaders) {
    sourcesTried.push(loader.id);
    try {
      const result = await withTimeout(loader.load(), SOURCE_TIMEOUT_MS);
      if (result === TIMED_OUT) {
        missing.push(`${loader.id}:TIMEOUT`);
        continue;
      }
      if (result.bars.length) return { ...result, source: loader.id, sourcesTried };
      missing.push(...result.missing.map((item) => `${loader.id}:${item}`));
    } catch {
      missing.push(`${loader.id}:FAILED`);
    }
  }
  return { ...emptyMarketResult(symbol, "none", missing.length ? missing : ["ALL_SOURCES_FAILED"]), sourcesTried };
}

export async function fetchStooqBars(symbol: string, fetchImpl: typeof fetch = fetch): Promise<MarketDataResult> {
  const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqSymbol(symbol))}&i=d`;
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return emptyMarketResult(symbol, "stooq", [`HTTP_${response.status}`]);
    const bars = parseStooqCsv(await response.text());
    return barsResult(symbol, "stooq", bars, bars.length ? [] : ["NO_BARS"]);
  } catch {
    return emptyMarketResult(symbol, "stooq", ["TIMEOUT_OR_NETWORK"]);
  }
}

export async function fetchNaverBars(symbol: string, fetchImpl: typeof fetch = fetch): Promise<MarketDataResult> {
  const code = krCode(symbol);
  if (!code) return emptyMarketResult(symbol, "naver", ["NAVER_KR_ONLY"]);
  const end = new Date();
  const start = new Date(Date.now() - 900 * 86_400_000);
  const url = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${ymd(start)}&endTime=${ymd(end)}&timeframe=day`;
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return emptyMarketResult(symbol, "naver", [`HTTP_${response.status}`]);
    const bars = parseNaverChart(await response.text());
    return barsResult(symbol, "naver", bars, bars.length ? ["UNOFFICIAL_NAVER"] : ["NO_BARS"]);
  } catch {
    return emptyMarketResult(symbol, "naver", ["TIMEOUT_OR_NETWORK"]);
  }
}

export function parseStooqCsv(text: string): Bar[] {
  const lines = text.trim().split(/\r?\n/).slice(1);
  const bars: Bar[] = [];
  for (const line of lines) {
    const [date, open, high, low, close, volume] = line.split(",");
    const parsed = toBar(date ?? "", open, high, low, close, volume);
    if (parsed) bars.push(parsed);
  }
  return bars;
}

export function parseNaverChart(text: string): Bar[] {
  const cleaned = text.replace(/'/g, '"').trim();
  let rows: unknown;
  try {
    rows = JSON.parse(cleaned);
  } catch {
    return [];
  }
  if (!Array.isArray(rows)) return [];
  const bars: Bar[] = [];
  for (const row of rows.slice(1)) {
    if (!Array.isArray(row)) continue;
    const [date, open, high, low, close, volume] = row;
    const parsed = toBar(String(date ?? ""), open, high, low, close, volume);
    if (parsed) bars.push(parsed);
  }
  return bars;
}

function toBar(date: unknown, open: unknown, high: unknown, low: unknown, close: unknown, volume: unknown): Bar | null {
  const rawDate = String(date ?? "").trim();
  const iso = /^\d{8}$/.test(rawDate)
    ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}T00:00:00.000Z`
    : /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? new Date(`${rawDate.slice(0, 10)}T00:00:00.000Z`).toISOString()
      : "";
  const closeValue = finiteNumber(close);
  const highValue = finiteNumber(high);
  const lowValue = finiteNumber(low);
  const openValue = finiteNumber(open);
  const volumeValue = finiteNumber(volume);
  if (!iso || closeValue === null || closeValue <= 0 || highValue === null || lowValue === null || openValue === null || openValue <= 0) return null;
  if (lowValue > highValue) return null;
  return { date: iso, open: openValue, high: highValue, low: lowValue, close: closeValue, volume: volumeValue !== null && volumeValue >= 0 ? volumeValue : 0 };
}

function barsResult(symbol: string, source: string, bars: Bar[], missing: string[]): MarketDataResult {
  const ordered = [...bars].sort((left, right) => left.date.localeCompare(right.date));
  return {
    symbol,
    bars: ordered,
    source,
    asOf: ordered.at(-1)?.date ?? null,
    splitAdjusted: false,
    quality: ordered.length ? "PARTIAL" : "UNMEASURED",
    missing,
  };
}

function ymd(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}
