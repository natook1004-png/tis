import type { Bar } from "../analysis/bars.js";
import { finiteNumber } from "../number.js";
import { emptyMarketResult, type MarketDataResult, type MarketDataSource } from "./types.js";

const ENDPOINT = "https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V2/getStockPriceInfo_V2";

export function createKrxSource(apiKey: string, fetchImpl: typeof fetch = fetch): MarketDataSource {
  return {
    id: "krx",
    async getDailyBars(symbol: string, lookbackDays: number): Promise<MarketDataResult> {
      const code = symbol.replace(/\.(KS|KQ)$/i, "");
      if (!/^\d{6}$/.test(code)) return emptyMarketResult(symbol, "krx", ["KRX_REQUIRES_SIX_DIGIT_CODE"]);
      if (!apiKey.trim()) return emptyMarketResult(symbol, "krx", ["KRX_API_KEY_NOT_CONFIGURED"]);
      const end = new Date();
      const begin = new Date(Date.now() - lookbackDays * 86_400_000);
      const url = new URL(ENDPOINT);
      url.searchParams.set("serviceKey", apiKey.trim());
      url.searchParams.set("resultType", "json");
      url.searchParams.set("numOfRows", "1000");
      url.searchParams.set("pageNo", "1");
      url.searchParams.set("likeSrtnCd", code);
      url.searchParams.set("beginBasDt", ymd(begin));
      url.searchParams.set("endBasDt", ymd(end));
      try {
        const response = await fetchImpl(url);
        if (!response.ok) return emptyMarketResult(code, "krx", [`KRX_HTTP_${response.status}`]);
        const payload = (await response.json()) as Record<string, unknown>;
        const items = extractItems(payload);
        const bars = items
          .map((item) => toBar(item))
          .filter((bar): bar is Bar => bar !== null)
          .sort((left, right) => left.date.localeCompare(right.date));
        return {
          symbol: code,
          bars,
          source: "krx-data-go-kr",
          asOf: bars.at(-1)?.date ?? null,
          splitAdjusted: false,
          quality: bars.length ? "PARTIAL" : "UNMEASURED",
          missing: bars.length ? ["SPLIT_ADJUSTMENT_UNMEASURED", "PUBLIC_NURI_TYPE4_NO_REDISTRIBUTION"] : ["NO_BARS"],
        };
      } catch {
        return emptyMarketResult(code, "krx", ["KRX_REQUEST_FAILED"]);
      }
    },
  };
}

function extractItems(payload: Record<string, unknown>): Record<string, unknown>[] {
  const response = payload.response as Record<string, unknown> | undefined;
  const body = response?.body as Record<string, unknown> | undefined;
  const items = body?.items as Record<string, unknown> | undefined;
  const item = items?.item;
  if (Array.isArray(item)) return item as Record<string, unknown>[];
  if (item && typeof item === "object") return [item as Record<string, unknown>];
  return [];
}

function toBar(item: Record<string, unknown>): Bar | null {
  const rawDate = String(item.basDt ?? "");
  if (!/^\d{8}$/.test(rawDate)) return null;
  const close = finiteNumber(item.clpr);
  const high = finiteNumber(item.hipr);
  const low = finiteNumber(item.lopr);
  const open = finiteNumber(item.mkp);
  const volume = finiteNumber(item.trqu);
  if (close === null || high === null || low === null || open === null || volume === null || close <= 0) return null;
  return {
    date: `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}T00:00:00.000Z`,
    open,
    high,
    low,
    close,
    volume,
  };
}

function ymd(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}
