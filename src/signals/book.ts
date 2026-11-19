import type { RuntimeEnv } from "../env.js";
import type { Bar } from "../analysis/bars.js";
import { evaluateHorizons, horizonStats, HORIZONS, type Outcome } from "./outcomes.js";
import { isRecordable, type WhyCard } from "./why.js";

export type StoredSignal = WhyCard & {
  id: string;
  recordedAt: string;
  outcomes: Outcome[];
};

const INDEX_KEY = "signals:index";
const MAX_SIGNALS = 500;

export async function recordSignals(env: RuntimeEnv, cards: readonly WhyCard[]): Promise<StoredSignal[]> {
  const stored: StoredSignal[] = [];
  for (const card of cards) {
    if (!isRecordable(card)) continue;
    const id = `${card.type}:${card.ticker}:${card.date}`;
    const existing = await env.TIS_CACHE.get(signalKey(id));
    if (existing) {
      stored.push(JSON.parse(existing) as StoredSignal);
      continue;
    }
    const record: StoredSignal = {
      ...card,
      id,
      recordedAt: new Date().toISOString(),
      outcomes: evaluateHorizons(card.entryPrice, card.date, []),
    };
    await env.TIS_CACHE.put(signalKey(id), JSON.stringify(record));
    const index = await readIndex(env);
    index.unshift(id);
    await env.TIS_CACHE.put(INDEX_KEY, JSON.stringify(index.slice(0, MAX_SIGNALS)));
    stored.push(record);
  }
  return stored;
}

export async function listSignals(env: RuntimeEnv, limit: number): Promise<StoredSignal[]> {
  const index = await readIndex(env);
  const records: StoredSignal[] = [];
  for (const id of index.slice(0, limit)) {
    const raw = await env.TIS_CACHE.get(signalKey(id));
    if (raw) records.push(JSON.parse(raw) as StoredSignal);
  }
  return records;
}

export async function signalStats(env: RuntimeEnv) {
  const records = await listSignals(env, MAX_SIGNALS);
  const types = ["tis5", "reversal256"] as const;
  const byType = Object.fromEntries(
    types.map((type) => {
      const group = records.filter((record) => record.type === type);
      const byHorizon = Object.fromEntries(
        HORIZONS.map((horizon) => [String(horizon), horizonStats(group.flatMap((record) => record.outcomes.filter((outcome) => outcome.horizon === horizon)))]),
      );
      return [type, { count: group.length, byHorizon }];
    }),
  );
  return {
    definition: "hit = horizon close return > 0. MAE is the worst low in the window versus entry. Pending horizons are excluded.",
    byType,
    feedsAutoTrading: false as const,
    orderPlaced: false as const,
  };
}

export async function evaluateMaturedSignals(env: RuntimeEnv, loadBars: (symbol: string) => Promise<Bar[]>): Promise<{ updated: number }> {
  const index = await readIndex(env);
  let updated = 0;
  for (const id of index) {
    const raw = await env.TIS_CACHE.get(signalKey(id));
    if (!raw) continue;
    const record = JSON.parse(raw) as StoredSignal;
    if (record.outcomes.every((outcome) => outcome.status === "measured")) continue;
    let bars: Bar[] = [];
    try {
      bars = await loadBars(record.ticker);
    } catch {
      continue;
    }
    const outcomes = evaluateHorizons(record.entryPrice, record.date, bars);
    const changed = JSON.stringify(outcomes) !== JSON.stringify(record.outcomes);
    if (!changed) continue;
    record.outcomes = outcomes;
    await env.TIS_CACHE.put(signalKey(id), JSON.stringify(record));
    updated += 1;
  }
  return { updated };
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

function signalKey(id: string): string {
  return `signal:${id}`;
}
