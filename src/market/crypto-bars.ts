// 코인 4시간봉(또는 1시간·1일) 공개 시세 — 키 없이 거래소 공개 API에서 받는다 (2026-12-06, owner: claude).
// 1순위 Binance 공개 시세 미러(data-api.binance.vision), 실패하면 Bybit 공개 시세. 둘 다 실패하면 UNMEASURED.
// 아직 끝나지 않은 마지막 봉은 빼고 돌려준다(확정봉만). 주문·계정 API는 쓰지 않는다.
import type { Bar } from "../analysis/bars.js";

export type CryptoInterval = "1h" | "4h" | "1d";
export type CryptoBarsResult = { symbol: string; interval: CryptoInterval; bars: Bar[]; source: string | null; quality: "MEASURED" | "PARTIAL" | "UNMEASURED"; missing: string[] };

const MS: Record<CryptoInterval, number> = { "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
const BYBIT_INTERVAL: Record<CryptoInterval, string> = { "1h": "60", "4h": "240", "1d": "D" };

export function cryptoSymbolOk(symbol: string): boolean {
  return /^[A-Z0-9]{2,12}USDT$/.test(symbol);
}

const toBar = (openTime: number, o: unknown, h: unknown, l: unknown, c: unknown, v: unknown): Bar | null => {
  const n = [o, h, l, c, v].map((x) => Number(x));
  if (!Number.isFinite(openTime) || n.some((x) => !Number.isFinite(x))) return null;
  const [open, high, low, close, volume] = n as [number, number, number, number, number];
  if (!(high >= low) || close <= 0) return null;
  return { date: new Date(openTime).toISOString(), open, high, low, close, volume };
};

async function getJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchImpl(url, { headers: { accept: "application/json", "user-agent": "tis-lens/1.0" } });
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  return res.json();
}

async function fromBinance(fetchImpl: typeof fetch, symbol: string, interval: CryptoInterval, count: number): Promise<Bar[]> {
  const byTime = new Map<number, Bar>();
  let endTime: number | null = null;
  for (let page = 0; page < 5 && byTime.size < count; page++) {
    const limit = Math.min(1000, count - byTime.size + 1);
    const url = `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}${endTime ? `&endTime=${endTime}` : ""}`;
    const rows = await getJson(fetchImpl, url);
    if (!Array.isArray(rows) || rows.length === 0) break;
    let oldest = Infinity;
    for (const r of rows) {
      if (!Array.isArray(r)) continue;
      const t = Number(r[0]);
      const b = toBar(t, r[1], r[2], r[3], r[4], r[5]);
      if (b) byTime.set(t, b);
      oldest = Math.min(oldest, t);
    }
    if (!Number.isFinite(oldest) || rows.length < limit) break;
    endTime = oldest - 1;
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}

async function fromBybit(fetchImpl: typeof fetch, symbol: string, interval: CryptoInterval, count: number): Promise<Bar[]> {
  const byTime = new Map<number, Bar>();
  let end: number | null = null;
  for (let page = 0; page < 5 && byTime.size < count; page++) {
    const url = `https://api.bybit.com/v5/market/kline?category=spot&symbol=${symbol}&interval=${BYBIT_INTERVAL[interval]}&limit=1000${end ? `&end=${end}` : ""}`;
    const body = (await getJson(fetchImpl, url)) as { result?: { list?: unknown[] } };
    const rows = body?.result?.list;
    if (!Array.isArray(rows) || rows.length === 0) break;
    let oldest = Infinity;
    for (const r of rows) {
      if (!Array.isArray(r)) continue;
      const t = Number(r[0]);
      const b = toBar(t, r[1], r[2], r[3], r[4], r[5]);
      if (b) byTime.set(t, b);
      oldest = Math.min(oldest, t);
    }
    if (!Number.isFinite(oldest) || rows.length < 1000) break;
    end = oldest - 1;
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}

/** 확정봉만 남긴다: 시작 시각 + 봉 길이가 지금보다 늦으면(진행 중) 뺀다 */
export function closedOnly(bars: Bar[], interval: CryptoInterval, now: number): Bar[] {
  return bars.filter((b) => Date.parse(b.date) + MS[interval] <= now);
}

export async function loadCryptoBars(symbol: string, interval: CryptoInterval, count: number, deps: { fetchImpl?: typeof fetch; now?: number } = {}): Promise<CryptoBarsResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? Date.now();
  const sym = symbol.toUpperCase();
  if (!cryptoSymbolOk(sym)) return { symbol: sym, interval, bars: [], source: null, quality: "UNMEASURED", missing: ["SYMBOL_NOT_SUPPORTED"] };
  const want = Math.max(50, Math.min(count, 4000));
  const missing: string[] = [];
  for (const [name, load] of [["binance", fromBinance], ["bybit", fromBybit]] as const) {
    try {
      const bars = closedOnly(await load(fetchImpl, sym, interval, want + 1), interval, now).slice(-want);
      if (bars.length >= 50) return { symbol: sym, interval, bars, source: name, quality: bars.length >= Math.min(want, 300) ? "MEASURED" : "PARTIAL", missing };
      missing.push(`${name.toUpperCase()}_TOO_FEW_BARS`);
    } catch (e) {
      missing.push(`${name.toUpperCase()}_${e instanceof Error ? e.message : "ERROR"}`);
    }
  }
  return { symbol: sym, interval, bars: [], source: null, quality: "UNMEASURED", missing };
}
