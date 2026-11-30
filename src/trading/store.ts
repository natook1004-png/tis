import { accountMasked } from "../auth.js";
import type { RuntimeEnv } from "../env.js";
import { logError } from "../log.js";

export type HaltState = { halted: boolean; reason: string | null };

export async function readHalt(env: RuntimeEnv): Promise<HaltState> {
  try {
    const raw = await env.TIS_CACHE.get("trading:halt");
    if (!raw) return { halted: false, reason: null };
    const parsed = JSON.parse(raw) as { reason?: string };
    return { halted: true, reason: parsed.reason ?? "HALTED" };
  } catch {
    return { halted: true, reason: "HALT_STATE_UNMEASURED" };
  }
}

export async function writeHalt(env: RuntimeEnv, reason: string): Promise<void> {
  await env.TIS_CACHE.put("trading:halt", JSON.stringify({ halted: true, reason, at: new Date().toISOString() }));
}

export async function clearHalt(env: RuntimeEnv): Promise<void> {
  await env.TIS_CACHE.delete("trading:halt");
}

type IdempotencyRecord = { status: "pending" | "sent" | "rejected" | "uncertain"; orderId: string | null; at: string };

export async function readIdempotency(env: RuntimeEnv, key: string): Promise<IdempotencyRecord | null> {
  const raw = await env.TIS_CACHE.get(`idem:${key}`);
  if (!raw) return null;
  return JSON.parse(raw) as IdempotencyRecord;
}

export async function writeIdempotency(env: RuntimeEnv, key: string, record: IdempotencyRecord): Promise<void> {
  await env.TIS_CACHE.put(`idem:${key}`, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 7 });
}

export async function withLock<T>(env: RuntimeEnv, name: string, fn: () => Promise<T>): Promise<T> {
  const holder = crypto.randomUUID();
  const key = `lock:${name}`;
  const existing = await env.TIS_CACHE.get(key);
  if (existing) {
    const parsed = JSON.parse(existing) as { until?: number };
    if ((parsed.until ?? 0) > Date.now()) throw new Error("LOCK_HELD");
  }
  const until = Date.now() + 30_000;
  await env.TIS_CACHE.put(key, JSON.stringify({ holder, until }), { expirationTtl: 60 });
  const check = await env.TIS_CACHE.get(key);
  if (!check || (JSON.parse(check) as { holder?: string }).holder !== holder) throw new Error("LOCK_CONFLICT");
  try {
    return await fn();
  } finally {
    const current = await env.TIS_CACHE.get(key);
    if (current && (JSON.parse(current) as { holder?: string }).holder === holder) await env.TIS_CACHE.delete(key);
  }
}

export async function readCounter(env: RuntimeEnv, key: string): Promise<number> {
  const raw = await env.TIS_CACHE.get(key);
  if (raw === null) return 0; // 오늘 아직 기록 없음
  const parsed = Number(raw);
  // 깨진 값은 0(=아무것도 안 산 것)으로 보지 않는다. NaN 을 돌려 assessOrder 가 NON_FINITE_INPUT 으로 막게 한다(fail-closed).
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export async function writeCounter(env: RuntimeEnv, key: string, value: number): Promise<void> {
  await env.TIS_CACHE.put(key, String(value), { expirationTtl: 60 * 60 * 48 });
}

export type AuditRecord = {
  id: string;
  at: string;
  kind: string;
  symbol: string | null;
  side: string | null;
  quantity: number | null;
  notional: number | null;
  currency: string | null;
  decision: string;
  reasons: string[];
  orderId: string | null;
  accountMasked: string | null;
  tradingMode: string;
  tradeExecution: boolean;
};

export async function writeAudit(env: RuntimeEnv, record: Omit<AuditRecord, "id" | "at" | "accountMasked"> & { at?: string }): Promise<AuditRecord> {
  const stored: AuditRecord = {
    ...record,
    id: crypto.randomUUID(),
    at: record.at ?? new Date().toISOString(),
    accountMasked: accountMasked(env),
  };
  const json = JSON.stringify(stored);
  await env.TIS_CACHE.put(`audit:${stored.id}`, json, { expirationTtl: 60 * 60 * 24 * 30 });
  const indexRaw = await env.TIS_CACHE.get("audit:index");
  const index = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
  index.unshift(stored.id);
  await env.TIS_CACHE.put("audit:index", JSON.stringify(index.slice(0, 200)));
  try {
    await env.TIS_ARCHIVE?.put(`audit/${stored.at.slice(0, 10)}/${stored.id}.json`, json);
  } catch (error) {
    logError({ message: "audit archive failed", error: error instanceof Error ? error.message : "error" });
  }
  return stored;
}

export async function listAudit(env: RuntimeEnv, limit: number): Promise<AuditRecord[]> {
  const indexRaw = await env.TIS_CACHE.get("audit:index");
  const index = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
  const records: AuditRecord[] = [];
  for (const id of index.slice(0, limit)) {
    const raw = await env.TIS_CACHE.get(`audit:${id}`);
    if (raw) records.push(JSON.parse(raw) as AuditRecord);
  }
  return records;
}
