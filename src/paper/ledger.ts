// 모의(paper) 주문·판단 기록. 기존 KV(TIS_CACHE)만 쓴다. 실거래 행은 쓰지 않고, 읽기에서도 mode가 paper가 아니면 버린다.
// 코인 모의 장부(paper:crypto:book:v1)는 읽기만 한다. 그 장부의 체결은 이 원장에 같은 orderId가 없을 때만 보기에 붙인다.
import type { RuntimeEnv } from "../env.js";
import { PAPER_BOOK_KEY } from "../jobs/paper-daily.js";
import { logError } from "../log.js";
import type { Market } from "../trading/hours.js";

export const PAPER_TRADE_INDEX_KEY = "paper:trades:v1:index";
const PREFIX = "paper:trades:v1:";
const MAX_ENTRIES = 500;

export type PaperTradeStatus = "filled" | "sent" | "blocked" | "rejected" | "uncertain" | "duplicate";
export type PaperPriceKind = "fill" | "order";

export type PaperTradeInput = {
  timestamp: string;
  symbol: string;
  market: Market;
  side: "buy" | "sell";
  qty: number;
  price: number | null;
  reason: string | null;
  signal: string | null;
  status: PaperTradeStatus;
  orderId: string | null;
};

export type PaperTradeRecord = {
  id: string;
  timestamp: string;
  symbol: string;
  market: Market;
  side: "buy" | "sell";
  qty: number | null;
  price: number | null;
  priceKind: PaperPriceKind | null;
  reason: string | null;
  signal: string | null;
  mode: "paper";
  label: "모의";
  status: PaperTradeStatus;
  orderId: string | null;
};

export type PaperTradeView = PaperTradeRecord & { origin: "ledger" | "crypto-book" };

export type PaperBookView = {
  quality: "MEASURED" | "UNMEASURED";
  cash: number | null;
  positions: { symbol: string; qty: number; avg: number }[];
  realizedToday: number | null;
  markQuality: "UNMEASURED";
  note: string;
};

const STATUSES = new Set<PaperTradeStatus>(["filled", "sent", "blocked", "rejected", "uncertain", "duplicate"]);
const MARKETS = new Set<Market>(["KR", "US", "CRYPTO"]);
const BOOK_NOTE = "코인 모의 장부입니다. 보유는 매입단가 기준이고 시가 평가는 미측정입니다. 실거래 잔고가 아닙니다.";

type RawBook = {
  cash?: unknown;
  pos?: Record<string, { qty?: unknown; avg?: unknown }>;
  realized?: Record<string, unknown>;
  fills?: { at?: unknown; symbol?: unknown; side?: unknown; qty?: unknown; price?: unknown; orderId?: unknown }[];
};

function positiveOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function qtyOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function clip(value: string | null | undefined, max: number): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
}

export async function recordPaperTrade(env: RuntimeEnv, input: PaperTradeInput): Promise<PaperTradeRecord> {
  if (!MARKETS.has(input.market) || !STATUSES.has(input.status) || (input.side !== "buy" && input.side !== "sell")) {
    throw new Error("PAPER_RECORD_INVALID");
  }
  const price = positiveOrNull(input.price);
  const record: PaperTradeRecord = {
    id: crypto.randomUUID(),
    timestamp: input.timestamp,
    symbol: input.symbol.trim().toUpperCase().slice(0, 32),
    market: input.market,
    side: input.side,
    qty: qtyOrNull(input.qty),
    price,
    priceKind: input.status === "filled" && price !== null ? "fill" : price !== null ? "order" : null,
    reason: clip(input.reason, 500),
    signal: clip(input.signal, 120),
    mode: "paper",
    label: "모의",
    status: input.status,
    orderId: clip(input.orderId, 80),
  };
  await env.TIS_CACHE.put(`${PREFIX}${record.id}`, JSON.stringify(record));
  const index = await readIndex(env);
  index.unshift(record.id);
  await env.TIS_CACHE.put(PAPER_TRADE_INDEX_KEY, JSON.stringify(index.slice(0, MAX_ENTRIES)));
  return record;
}

export async function recordPaperTradeSafely(env: RuntimeEnv, input: PaperTradeInput): Promise<void> {
  try {
    await recordPaperTrade(env, input);
  } catch (error) {
    logError({ message: "paper trade record failed", error: error instanceof Error ? error.message : "error" });
  }
}

export async function listPaperTrades(env: RuntimeEnv, limit: number, now = new Date()): Promise<{ trades: PaperTradeView[]; book: PaperBookView }> {
  const cap = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 200) : 50;
  const ledger = await readLedger(env);
  const bookRaw = await readBook(env);
  const seen = new Set(ledger.map((row) => row.orderId).filter((id): id is string => Boolean(id)));
  const fromBook = bookFills(bookRaw).filter((row) => !row.orderId || !seen.has(row.orderId));
  const trades = [...ledger.map((row) => ({ ...row, origin: "ledger" as const })), ...fromBook]
    .sort((left, right) => right.timestamp.localeCompare(left.timestamp))
    .slice(0, cap);
  return { trades, book: bookView(bookRaw, now) };
}

async function readLedger(env: RuntimeEnv): Promise<PaperTradeRecord[]> {
  const index = await readIndex(env);
  const entries: PaperTradeRecord[] = [];
  for (const id of index.slice(0, MAX_ENTRIES)) {
    const raw = await env.TIS_CACHE.get(`${PREFIX}${id}`);
    const row = raw ? parseRecord(raw) : null;
    if (row) entries.push(row);
  }
  return entries;
}

function parseRecord(raw: string): PaperTradeRecord | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PaperTradeRecord>;
    if (parsed.mode !== "paper") return null;
    if (parsed.side !== "buy" && parsed.side !== "sell") return null;
    if (typeof parsed.market !== "string" || !MARKETS.has(parsed.market)) return null;
    if (typeof parsed.status !== "string" || !STATUSES.has(parsed.status)) return null;
    if (typeof parsed.symbol !== "string" || typeof parsed.timestamp !== "string") return null;
    const price = positiveOrNull(parsed.price);
    return {
      id: typeof parsed.id === "string" ? parsed.id : "",
      timestamp: parsed.timestamp,
      symbol: parsed.symbol.trim().toUpperCase().slice(0, 32),
      market: parsed.market,
      side: parsed.side,
      qty: qtyOrNull(parsed.qty),
      price,
      priceKind: parsed.status === "filled" && price !== null ? "fill" : price !== null ? "order" : null,
      reason: clip(typeof parsed.reason === "string" ? parsed.reason : null, 500),
      signal: clip(typeof parsed.signal === "string" ? parsed.signal : null, 120),
      mode: "paper",
      label: "모의",
      status: parsed.status,
      orderId: clip(typeof parsed.orderId === "string" ? parsed.orderId : null, 80),
    };
  } catch {
    return null;
  }
}

function bookFills(book: RawBook | null): PaperTradeView[] {
  if (!book || !Array.isArray(book.fills)) return [];
  const rows: PaperTradeView[] = [];
  for (const fill of book.fills) {
    if (!fill || (fill.side !== "buy" && fill.side !== "sell")) continue;
    const symbol = typeof fill.symbol === "string" ? fill.symbol.trim().toUpperCase().slice(0, 32) : "";
    const timestamp = typeof fill.at === "string" ? fill.at : "";
    if (!symbol || !timestamp) continue;
    const price = positiveOrNull(fill.price);
    const orderId = typeof fill.orderId === "string" ? fill.orderId : null;
    rows.push({
      id: `book:${orderId ?? timestamp}`,
      timestamp,
      symbol,
      market: "CRYPTO",
      side: fill.side,
      qty: qtyOrNull(fill.qty),
      price,
      priceKind: price !== null ? "fill" : null,
      reason: null,
      signal: null,
      mode: "paper",
      label: "모의",
      status: "filled",
      orderId,
      origin: "crypto-book",
    });
  }
  return rows;
}

function bookView(book: RawBook | null, now: Date): PaperBookView {
  if (!book || typeof book.cash !== "number" || !Number.isFinite(book.cash)) {
    return { quality: "UNMEASURED", cash: null, positions: [], realizedToday: null, markQuality: "UNMEASURED", note: BOOK_NOTE };
  }
  const day = now.toISOString().slice(0, 10);
  const realized = book.realized?.[day];
  const positions = Object.entries(book.pos ?? {}).flatMap(([symbol, pos]) => {
    if (!pos || typeof pos.qty !== "number" || typeof pos.avg !== "number") return [];
    if (!Number.isFinite(pos.qty) || !Number.isFinite(pos.avg)) return [];
    return [{ symbol: symbol.trim().toUpperCase(), qty: pos.qty, avg: pos.avg }];
  });
  return {
    quality: "MEASURED",
    cash: book.cash,
    positions,
    realizedToday: typeof realized === "number" && Number.isFinite(realized) ? realized : 0,
    markQuality: "UNMEASURED",
    note: BOOK_NOTE,
  };
}

async function readBook(env: RuntimeEnv): Promise<RawBook | null> {
  try {
    const raw = await env.TIS_CACHE.get(PAPER_BOOK_KEY);
    return raw ? (JSON.parse(raw) as RawBook) : null;
  } catch {
    return null;
  }
}

async function readIndex(env: RuntimeEnv): Promise<string[]> {
  const raw = await env.TIS_CACHE.get(PAPER_TRADE_INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}
