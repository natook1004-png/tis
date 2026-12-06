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
  const res = await fetchImpl(url, { headers: { accept: "application/json", "user-agent": "tis-lens/1.0" }, signal: AbortSignal.timeout(8000) }); // 막힌 출처에서 오래 기다리지 않음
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

const OKX_BAR: Record<CryptoInterval, string> = { "1h": "1H", "4h": "4Hutc", "1d": "1Dutc" };
const KRAKEN_INTERVAL: Record<CryptoInterval, number> = { "1h": 60, "4h": 240, "1d": 1440 };

async function fromOkx(fetchImpl: typeof fetch, symbol: string, interval: CryptoInterval, count: number): Promise<Bar[]> {
  const inst = symbol.replace(/USDT$/, "-USDT");
  const byTime = new Map<number, Bar>();
  let after: number | null = null;
  for (let page = 0; page < 40 && byTime.size < count; page++) {
    const url = `https://www.okx.com/api/v5/market/history-candles?instId=${inst}&bar=${OKX_BAR[interval]}&limit=100${after ? `&after=${after}` : ""}`;
    const body = (await getJson(fetchImpl, url)) as { code?: string; data?: unknown[] };
    const rows = body?.data;
    if (body?.code !== "0" || !Array.isArray(rows) || rows.length === 0) { if (page === 0) throw new Error(`CODE_${body?.code ?? "?"}`); break; }
    let oldest = Infinity;
    for (const r of rows) {
      if (!Array.isArray(r)) continue;
      const t = Number(r[0]);
      const b = toBar(t, r[1], r[2], r[3], r[4], r[5]);
      if (b) byTime.set(t, b);
      oldest = Math.min(oldest, t);
    }
    if (!Number.isFinite(oldest) || rows.length < 100) break;
    after = oldest;
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}

/** Kraken 공개 OHLC: 최근 720봉까지만 준다(과거 검증 길이가 짧아짐) */
async function fromKraken(fetchImpl: typeof fetch, symbol: string, interval: CryptoInterval): Promise<Bar[]> {
  const pair = symbol.replace(/^BTC/, "XBT");
  const body = (await getJson(fetchImpl, `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${KRAKEN_INTERVAL[interval]}`)) as { error?: string[]; result?: Record<string, unknown> };
  if (body?.error?.length) throw new Error(String(body.error[0]).slice(0, 40));
  const key = Object.keys(body?.result ?? {}).find((k) => k !== "last");
  const rows = key ? (body.result![key] as unknown[]) : [];
  const out: Bar[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(r)) continue;
    const b = toBar(Number(r[0]) * 1000, r[1], r[2], r[3], r[4], r[6]);
    if (b) out.push(b);
  }
  return out;
}

/** 1시간봉을 UTC 기준 4시간·1일 칸으로 묶는다(칸 안의 시간이 빠져도 있는 봉으로 만든다) */
export function aggregateBars(hourly: readonly Bar[], interval: CryptoInterval): Bar[] {
  if (interval === "1h") return hourly.slice();
  const ms = MS[interval];
  const map = new Map<number, Bar>();
  for (const h of [...hourly].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) {
    const t = Date.parse(h.date);
    const k = Math.floor(t / ms) * ms;
    const cur = map.get(k);
    if (!cur) map.set(k, { date: new Date(k).toISOString(), open: h.open ?? h.close, high: h.high, low: h.low, close: h.close, volume: h.volume || 0 });
    else { cur.high = Math.max(cur.high, h.high); cur.low = Math.min(cur.low, h.low); cur.close = h.close; cur.volume += h.volume || 0; }
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}

export type ExtraSource = { name: string; load: (symbol: string, interval: CryptoInterval, count: number) => Promise<Bar[]> };

/** 확정봉만 남긴다: 시작 시각 + 봉 길이가 지금보다 늦으면(진행 중) 뺀다 */
export function closedOnly(bars: Bar[], interval: CryptoInterval, now: number): Bar[] {
  return bars.filter((b) => Date.parse(b.date) + MS[interval] <= now);
}

export async function loadCryptoBars(symbol: string, interval: CryptoInterval, count: number, deps: { fetchImpl?: typeof fetch; now?: number; extra?: ExtraSource[] } = {}): Promise<CryptoBarsResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? Date.now();
  const sym = symbol.toUpperCase();
  if (!cryptoSymbolOk(sym)) return { symbol: sym, interval, bars: [], source: null, quality: "UNMEASURED", missing: ["SYMBOL_NOT_SUPPORTED"] };
  const want = Math.max(50, Math.min(count, 4000));
  const missing: string[] = [];
  // Cloudflare에서 막히는 거래소가 있어(2026-12-06 Binance·Bybit 403 확인) 여러 공개 출처를 차례로 쓴다.
  const sources: ExtraSource[] = [
    { name: "binance", load: (sy, iv, n) => fromBinance(fetchImpl, sy, iv, n) },
    { name: "bybit", load: (sy, iv, n) => fromBybit(fetchImpl, sy, iv, n) },
    { name: "okx", load: (sy, iv, n) => fromOkx(fetchImpl, sy, iv, n) },
    { name: "kraken", load: (sy, iv) => fromKraken(fetchImpl, sy, iv) },
    ...(deps.extra ?? []),
  ];
  for (const { name, load } of sources) {
    try {
      const bars = closedOnly(await load(sym, interval, want + 1), interval, now).slice(-want);
      if (bars.length >= 50) return { symbol: sym, interval, bars, source: name, quality: bars.length >= Math.min(want, 300) ? "MEASURED" : "PARTIAL", missing };
      missing.push(`${name.toUpperCase()}_TOO_FEW_BARS`);
    } catch (e) {
      missing.push(`${name.toUpperCase()}_${e instanceof Error ? e.message : "ERROR"}`);
    }
  }
  return { symbol: sym, interval, bars: [], source: null, quality: "UNMEASURED", missing };
}
