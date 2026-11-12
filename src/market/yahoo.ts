import { Cookie, Store, type SerializedCookie } from "tough-cookie";
import YahooFinance from "yahoo-finance2";
import { ExtendedCookieJar } from "yahoo-finance2/lib/cookieJar";
import type { Bar } from "../analysis/bars.js";
import { emptyMarketResult, type MarketDataResult, type MarketDataSource } from "./types.js";

type CookieKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

class KvCookieStore extends Store {
  override synchronous = false;
  private cookies: SerializedCookie[] = [];

  constructor(
    private readonly kv: CookieKv,
    private readonly key: string,
  ) {
    super();
  }

  async load(): Promise<void> {
    const raw = await this.kv.get(this.key);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as SerializedCookie[];
      if (Array.isArray(parsed)) this.cookies = parsed;
    } catch {
      this.cookies = [];
    }
  }

  override async findCookie(domain: string | null, path: string | null, key: string | null): Promise<Cookie | undefined> {
    const found = this.cookies.find((cookie) => cookie.domain === domain && cookie.path === path && cookie.key === key);
    return found ? Cookie.fromJSON(found) : undefined;
  }

  override async findCookies(): Promise<Cookie[]> {
    return this.cookies.flatMap((cookie) => {
      const parsed = Cookie.fromJSON(cookie);
      return parsed ? [parsed] : [];
    });
  }

  override async putCookie(cookie: Cookie): Promise<void> {
    const json = cookie.toJSON();
    this.cookies = this.cookies.filter((item) => !(item.domain === json.domain && item.path === json.path && item.key === json.key));
    this.cookies.push(json);
    await this.persist();
  }

  override async updateCookie(_oldCookie: Cookie, newCookie: Cookie): Promise<void> {
    await this.putCookie(newCookie);
  }

  override async removeCookie(domain: string | null, path: string | null, key: string | null): Promise<void> {
    this.cookies = this.cookies.filter((item) => !(item.domain === domain && item.path === path && item.key === key));
    await this.persist();
  }

  override async removeCookies(domain: string, path: string | null): Promise<void> {
    this.cookies = this.cookies.filter((item) => item.domain !== domain || (path !== null && item.path !== path));
    await this.persist();
  }

  override async removeAllCookies(): Promise<void> {
    this.cookies = [];
    await this.persist();
  }

  override async getAllCookies(): Promise<Cookie[]> {
    return this.findCookies();
  }

  private async persist(): Promise<void> {
    await this.kv.put(this.key, JSON.stringify(this.cookies), { expirationTtl: 60 * 60 * 24 * 7 });
  }
}

export function yahooSymbol(symbol: string): string | null {
  const upper = symbol.trim().toUpperCase();
  if (/^\d{6}$/.test(upper)) return null;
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

function roundPrice(value: number): number {
  return Math.round(value * 10000) / 10000;
}
