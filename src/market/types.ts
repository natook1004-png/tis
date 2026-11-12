import type { Bar } from "../analysis/bars.js";
import type { Quality } from "../number.js";

export type MarketDataResult = {
  symbol: string;
  bars: Bar[];
  source: string;
  asOf: string | null;
  splitAdjusted: boolean;
  quality: Quality;
  missing: string[];
};

export interface MarketDataSource {
  readonly id: string;
  getDailyBars(symbol: string, lookbackDays: number): Promise<MarketDataResult>;
}

export const emptyMarketResult = (symbol: string, source: string, missing: string[]): MarketDataResult => ({
  symbol,
  bars: [],
  source,
  asOf: null,
  splitAdjusted: false,
  quality: "UNMEASURED",
  missing,
});
