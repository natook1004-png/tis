import { TIS5_COMPREHENSIVE_WEIGHTS, TIS5_UPSIDE_WEIGHTS } from "./legacy-score.js";
import { PUBLISHED_LEVERAGE } from "./divergence.js";
import { TIS5_UNDERLYING_MAP } from "./exposure.js";
import { REVERSAL_CONDITION, REVERSAL_CONFIRMATION } from "../conditions/dsl.js";

export function rulesDocument() {
  return {
    engine: "TIS5",
    source: "legacy-etf-tis5-and-stated-256-rule",
    younghakRuntime: "INACCESSIBLE",
    weights: {
      comprehensive: TIS5_COMPREHENSIVE_WEIGHTS,
      upside: TIS5_UPSIDE_WEIGHTS,
      legacyComposition: "0.60 expert + 0.15 momentum + 0.15 technical + 0.10 macro",
      expert: "0.40 comprehensiveV4 + 0.35 upsideV2 + 0.25 min(upsidePct, 100)",
    },
    reversal256: {
      observation: REVERSAL_CONDITION,
      confirmation: REVERSAL_CONFIRMATION,
      volatilityDefinition: "20-session high-low range divided by the last close, expressed in percent. This is the legacy base rule, not annualized standard deviation.",
      supplemental: ["improvingRs", "positiveFlow"],
      supplementalPolicy: "Missing supplemental inputs stay null and do not block confirmation. They are never filled with 0.",
    },
    leveragedDivergence: {
      formula: "gapPct = etfReturnPct - leverageFactor * underlyingReturnPct",
      zScore: "Current gap versus the prior window of measured gaps. A zero sample standard deviation is UNMEASURED, not a z-score of 0.",
      flag: "ABNORMAL_GAP when abs(z) >= threshold. ABNORMAL_GAP_DURING_DROP when that also coincides with an underlying drop or index drawdown at or beyond dropThresholdPct.",
      publishedLeverage: PUBLISHED_LEVERAGE,
      leveragePolicy: "Published factors are research defaults and produce PARTIAL leverage quality. Caller-supplied factors are MEASURED. Unknown factors are UNMEASURED and no gap is invented.",
      feedsAutoTrading: false,
      autoTradeConfig: "STRATEGY_ENABLED=true and STRATEGY_DIVERGENCE=true and STRATEGY_DIVERGENCE_SIDE=buy|sell. All default off.",
    },
    underlyingMap: TIS5_UNDERLYING_MAP,
    unmeasuredPolicy: "Missing inputs are UNMEASURED or PARTIAL. They are not reported as 0.",
    conditionDsl: "AND / OR / NOT, comparisons, arithmetic, SMA, EMA, RSI, REF, RANGE_PCT, VOLUME_RATIO, VOLATILITY. No eval.",
  };
}
