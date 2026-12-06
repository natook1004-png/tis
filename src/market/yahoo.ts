import { Cookie, Store, domainMatch, pathMatch, type SerializedCookie } from "tough-cookie";
import YahooFinance from "yahoo-finance2";
import { ExtendedCookieJar } from "yahoo-finance2/lib/cookieJar";
import type { Bar } from "../analysis/bars.js";
import { emptyMarketResult, type MarketDataResult, type MarketDataSource } from "./types.js";

type CookieKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

type StoreCallback<T> = (error: Error | null, result?: T) => void;

/** tough-cookie는 저장소 메서드에 마지막 인자로 콜백을 넘기고 그 콜백만 기다린다. 콜백이 오면 반드시 한 번 부른다. */
function settle<T>(work: Promise<T>, callback: unknown): Promise<T> {
  if (typeof callback === "function") {
    const cb = callback as StoreCallback<T>;
    work.then(
      (value) => cb(null, value),
      (error: unknown) => cb(error instanceof Error ? error : new Error(String(error))),
    );
  }
  return work;
}

// Grok 수정안(2026-11-20) 적용: 콜백 호출·도메인 필터·저장 실패 무시.
export class KvCookieStore extends Store {
  override synchronous = false;
  private cookies: SerializedCookie[] = [];

  constructor(
    private readonly kv: CookieKv,
    private readonly key: string,
  ) {
    super();
  }

  async load(): Promise<void> {
    try {
      const raw = await this.kv.get(this.key);
      const parsed = raw ? (JSON.parse(raw) as SerializedCookie[]) : [];
      this.cookies = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.cookies = [];
    }
  }

  private parsed(): Cookie[] {
    return this.cookies.flatMap((cookie) => {
      const parsed = Cookie.fromJSON(cookie);
      return parsed ? [parsed] : [];
    });
  }

  override findCookie(domain: string | null, path: string | null, key: string | null, callback?: unknown): Promise<Cookie | undefined> {
    const found = this.parsed().find((cookie) => cookie.domain === domain && cookie.path === path && cookie.key === key);
    return settle(Promise.resolve(found), callback);
  }

  override findCookies(domain: string | null, path: string | null, _allowSpecialUseDomain?: boolean, callback?: unknown): Promise<Cookie[]> {
    const cb = typeof _allowSpecialUseDomain === "function" ? _allowSpecialUseDomain : callback;
    const list = this.parsed().filter((cookie) => {
      if (domain && cookie.domain && !domainMatch(domain, cookie.domain)) return false;
      if (path && cookie.path && !pathMatch(path, cookie.path)) return false;
      return true;
    });
    return settle(Promise.resolve(list), cb);
  }

  override putCookie(cookie: Cookie, callback?: unknown): Promise<void> {
    const json = cookie.toJSON();
    this.cookies = this.cookies.filter((item) => !(item.domain === json.domain && item.path === json.path && item.key === json.key));
    this.cookies.push(json);
    return settle(this.persist(), callback);
  }

  override updateCookie(_oldCookie: Cookie, newCookie: Cookie, callback?: unknown): Promise<void> {
    return this.putCookie(newCookie, callback);
  }

  override removeCookie(domain: string | null, path: string | null, key: string | null, callback?: unknown): Promise<void> {
    this.cookies = this.cookies.filter((item) => !(item.domain === domain && item.path === path && item.key === key));
    return settle(this.persist(), callback);
  }

  override removeCookies(domain: string, path: string | null, callback?: unknown): Promise<void> {
    this.cookies = this.cookies.filter((item) => item.domain !== domain || (path !== null && item.path !== path));
    return settle(this.persist(), callback);
  }

  override removeAllCookies(callback?: unknown): Promise<void> {
    this.cookies = [];
    return settle(this.persist(), callback);
  }

  override getAllCookies(callback?: unknown): Promise<Cookie[]> {
    return settle(Promise.resolve(this.parsed()), callback);
  }

  /** 저장 실패는 쿠키 캐시만 건너뛴다. 시세 요청을 멈추지 않는다. */
  private async persist(): Promise<void> {
    try {
      await this.kv.put(this.key, JSON.stringify(this.cookies), { expirationTtl: 60 * 60 * 24 * 7 });
    } catch {
      // ignore
    }
  }
}

export function yahooSymbol(symbol: string): string | null {
  const upper = symbol.trim().toUpperCase();
  if (/^\d{6}$/.test(upper)) return null;
  const pair = /^([A-Z0-9]{2,10})(USDT|USDC)$/.exec(upper); // 코인 거래쌍 BTCUSDT → 야후 BTC-USD
  if (pair) return `${pair[1]}-USD`;
  if (/^[A-Z0-9.^=-]{1,16}$/.test(upper)) return upper;
  return null;
}

export function createYahooSource(kv: CookieKv, fetchImpl: typeof fetch = fetch): MarketDataSource {
  return {
    id: "yahoo",
    async getDailyBars(symbol: string, lookbackDays: number): Promise<MarketDataResult> {
      const yahooSymbolValue = yahooSymbol(symbol);
      if (!yahooSymbolValue) return emptyMarketResult(symbol, "yahoo", ["YAHOO_SYMBOL_SUFFIX_REQUIRED"]);
      const store = new KvCookieStore(kv, "yahoo:cookies");
      await store.load();
      const client = new YahooFinance({
        suppressNotices: ["yahooSurvey", "ripHistorical"],
        cookieJar: new ExtendedCookieJar(store),
        fetch: fetchImpl,
      });
      const period1 = new Date(Date.now() - lookbackDays * 86_400_000).toISOString().slice(0, 10);
      try {
        const chart = await client.chart(yahooSymbolValue, { period1, interval: "1d", return: "array" });
        const bars: Bar[] = [];
        let dropped = 0;
        for (const quote of chart.quotes) {
          if (quote.close === null || quote.high === null || quote.low === null || quote.open === null || quote.volume === null) {
            dropped += 1;
            continue;
          }
          const factor = quote.adjclose && quote.close > 0 ? quote.adjclose / quote.close : null;
          const close = factor && quote.adjclose ? quote.adjclose : quote.close;
          bars.push({
            date: quote.date.toISOString(),
            open: roundPrice(factor ? quote.open * factor : quote.open),
            high: roundPrice(factor ? quote.high * factor : quote.high),
            low: roundPrice(factor ? quote.low * factor : quote.low),
            close: roundPrice(close),
            volume: quote.volume,
          });
        }
        const splitAdjusted = bars.length > 0 && chart.quotes.some((quote) => quote.adjclose !== null && quote.adjclose !== undefined);
        return {
          symbol: yahooSymbolValue,
          bars,
          source: "yahoo",
          asOf: bars.at(-1)?.date ?? null,
          splitAdjusted,
          quality: bars.length ? (dropped ? "PARTIAL" : "MEASURED") : "UNMEASURED",
          missing: bars.length ? (dropped ? ["DROPPED_INCOMPLETE_BARS"] : []) : ["NO_BARS"],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "YAHOO_REQUEST_FAILED";
        return emptyMarketResult(yahooSymbolValue, "yahoo", [message.slice(0, 180)]);
      }
    },
  };
}

/** 1시간봉(최대 약 2년) — AI 렌즈가 4시간봉·일봉으로 묶어 쓴다(2026-12-06). 실패하면 빈 배열과 사유. */
export async function getYahooHourlyBars(kv: CookieKv, symbol: string, days: number, fetchImpl: typeof fetch = fetch): Promise<{ bars: Bar[]; error: string | null }> {
  const ys = yahooSymbol(symbol);
  if (!ys) return { bars: [], error: "YAHOO_SYMBOL" };
  const store = new KvCookieStore(kv, "yahoo:cookies");
  await store.load();
  const client = new YahooFinance({ suppressNotices: ["yahooSurvey", "ripHistorical"], cookieJar: new ExtendedCookieJar(store), fetch: fetchImpl });
  const span = Math.min(Math.max(days, 2), 720);
  const period1 = new Date(Date.now() - span * 86_400_000);
  try {
    const chart = await client.chart(ys, { period1, interval: "60m", return: "array" });
    const bars: Bar[] = [];
    for (const q of chart.quotes) {
      if (q.close === null || q.high === null || q.low === null || q.open === null) continue;
      bars.push({ date: q.date.toISOString(), open: q.open, high: q.high, low: q.low, close: q.close, volume: q.volume ?? 0 });
    }
    return { bars, error: bars.length ? null : "NO_BARS" };
  } catch (error) {
    return { bars: [], error: (error instanceof Error ? error.message : "YAHOO_REQUEST_FAILED").slice(0, 120) };
  }
}

function roundPrice(value: number): number {
  return Math.round(value * 10000) / 10000;
}
