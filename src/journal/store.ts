import type { RuntimeEnv } from "../env.js";
import { logError } from "../log.js";
import { blankNotes, withPnl, type JournalEntry, type JournalMode, type JournalNotes, type JournalSide } from "./pnl.js";

const INDEX_KEY = "journal:index";
const MAX_ENTRIES = 500;

export async function recordJournalEntry(env: RuntimeEnv, input: Omit<JournalEntry, "id" | "notes"> & { notes?: JournalNotes }): Promise<JournalEntry> {
  const entry: JournalEntry = {
    ...input,
    id: crypto.randomUUID(),
    notes: input.notes ?? blankNotes(),
  };
  await env.TIS_CACHE.put(journalKey(entry.id), JSON.stringify(entry));
  const index = await readIndex(env);
  index.unshift(entry.id);
  await env.TIS_CACHE.put(INDEX_KEY, JSON.stringify(index.slice(0, MAX_ENTRIES)));
  return entry;
}

/** 여러 줄을 한 번에(인덱스는 한 번만 쓴다). 오래된 것부터 넣어 최신이 앞에 오게 한다. */
export async function recordJournalEntries(env: { TIS_CACHE: RuntimeEnv["TIS_CACHE"] }, inputs: (Omit<JournalEntry, "id" | "notes"> & { notes?: JournalNotes })[]): Promise<number> {
  if (!inputs.length) return 0;
  const index = await readIndex(env as RuntimeEnv);
  const sorted = [...inputs].sort((a, b) => a.time.localeCompare(b.time));
  for (const input of sorted) {
    const entry: JournalEntry = { ...input, id: crypto.randomUUID(), notes: input.notes ?? blankNotes() };
    await env.TIS_CACHE.put(journalKey(entry.id), JSON.stringify(entry));
    index.unshift(entry.id);
  }
  await env.TIS_CACHE.put(INDEX_KEY, JSON.stringify(index.slice(0, MAX_ENTRIES)));
  return sorted.length;
}

export async function recordJournalEntrySafely(env: RuntimeEnv, input: Omit<JournalEntry, "id" | "notes">): Promise<void> {
  try {
    await recordJournalEntry(env, input);
  } catch (error) {
    logError({ message: "journal record failed", error: error instanceof Error ? error.message : "error" });
  }
}

export async function listJournal(env: RuntimeEnv, limit: number) {
  const index = await readIndex(env);
  const entries: JournalEntry[] = [];
  for (const id of index.slice(0, limit)) {
    const raw = await env.TIS_CACHE.get(journalKey(id));
    if (raw) entries.push(JSON.parse(raw) as JournalEntry);
  }
  return entries;
}

export async function updateJournalNote(
  env: RuntimeEnv,
  id: string,
  note: { reason?: unknown; review?: unknown; tags?: unknown },
): Promise<JournalEntry | null> {
  const raw = await env.TIS_CACHE.get(journalKey(id));
  if (!raw) return null;
  const entry = JSON.parse(raw) as JournalEntry;
  entry.notes = {
    reason: clip(note.reason, entry.notes.reason),
    review: clip(note.review, entry.notes.review),
    tags: Array.isArray(note.tags) ? note.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 10) : entry.notes.tags,
  };
  await env.TIS_CACHE.put(journalKey(id), JSON.stringify(entry));
  return entry;
}

export function journalView(entries: readonly JournalEntry[], marks: ReadonlyMap<string, number>) {
  return withPnl([...entries].reverse(), marks).reverse();
}

export function parseMarks(value: string | null): Map<string, number> {
  const marks = new Map<string, number>();
  if (!value) return marks;
  for (const part of value.split(",")) {
    const [ticker, raw] = part.split(":");
    const price = Number(raw);
    if (ticker && Number.isFinite(price) && price > 0) marks.set(ticker.trim().toUpperCase(), price);
  }
  return marks;
}

export function orderJournalInput(input: {
  ticker: string;
  side: JournalSide;
  quantity: number;
  price: number | null;
  time: string;
  mode: JournalMode;
  status: JournalEntry["status"];
  signalId: string | null;
  whySummaryKo: string | null;
  strategy: string | null;
  orderId: string | null;
  fillPrice?: number | null;
  fillQuantity?: number | null;
  fillTime?: string | null;
  exitPrice?: number | null;
}): Omit<JournalEntry, "id" | "notes"> {
  return {
    ticker: input.ticker,
    side: input.side,
    quantity: input.quantity,
    price: input.price,
    time: input.time,
    mode: input.mode,
    status: input.status,
    signalId: input.signalId,
    whySummaryKo: input.whySummaryKo,
    strategy: input.strategy,
    orderId: input.orderId,
    fillPrice: input.fillPrice ?? null,
    fillQuantity: input.fillQuantity ?? null,
    fillTime: input.fillTime ?? null,
    exitPrice: input.exitPrice ?? null,
  };
}

async function readIndex(env: RuntimeEnv): Promise<string[]> {
  const raw = await env.TIS_CACHE.get(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function journalKey(id: string): string {
  return `journal:${id}`;
}

function clip(value: unknown, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null || value === "") return null;
  return String(value).slice(0, 500);
}
