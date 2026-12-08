export interface MarketDataSeries {
  close: number[];
  high?: number[];
  low?: number[];
  volume?: number[];
}

export interface FeatureExtractionOptions {
  includeMarketStructure?: boolean;
  includeIndicators?: boolean;
  includeVolatility?: boolean;
  includeMomentum?: boolean;
}

export interface MarketStructureFeature {
  trend: 'UPTREND' | 'DOWNTREND' | 'SIDEWAYS';
  highestHigh: number | null;
  lowestLow: number | null;
}

export interface IndicatorFeature {
  sma20: number | null;
  sma50: number | null;
}

export interface VolatilityFeature {
  rangePercent: number | null;
}

export interface MomentumFeature {
  returnPercent: number | null;
}

export interface ExtractedFeatures {
  marketStructure?: MarketStructureFeature;
  indicators?: IndicatorFeature;
  volatility?: VolatilityFeature;
  momentum?: MomentumFeature;
}

export function extractSelectiveFeatures(
  data: MarketDataSeries,
  options: FeatureExtractionOptions = {}
): ExtractedFeatures {
  const result: ExtractedFeatures = {};

  if (!data || !data.close || data.close.length === 0) {
    return result;
  }

  const prices = data.close;
  const len = prices.length;

  if (options.includeMarketStructure) {
    const highs = data.high || prices;
    const lows = data.low || prices;
    const highestHigh = Math.max(...highs);
    const lowestLow = Math.min(...lows);
    const trend =
      prices[len - 1] > prices[0]
        ? 'UPTREND'
        : prices[len - 1] < prices[0]
        ? 'DOWNTREND'
        : 'SIDEWAYS';

    result.marketStructure = {
      trend,
      highestHigh: len > 0 ? highestHigh : null,
      lowestLow: len > 0 ? lowestLow : null,
    };
  }

  if (options.includeIndicators) {
    const calcSMA = (period: number): number | null => {
      if (len < period) return null;
      const slice = prices.slice(len - period);
      const sum = slice.reduce((acc, val) => acc + val, 0);
      return sum / period;
    };

    result.indicators = {
      sma20: calcSMA(20),
      sma50: calcSMA(50),
    };
  }

  if (options.includeVolatility) {
    const highs = data.high || prices;
    const lows = data.low || prices;
    const lastHigh = highs[len - 1];
    const lastLow = lows[len - 1];
    const rangePercent = lastLow > 0 ? ((lastHigh - lastLow) / lastLow) * 100 : null;

    result.volatility = {
      rangePercent,
    };
  }

  if (options.includeMomentum) {
    const first = prices[0];
    const last = prices[len - 1];
    const returnPercent = first > 0 ? ((last - first) / first) * 100 : null;

    result.momentum = {
      returnPercent,
    };
  }

  return result;
}
