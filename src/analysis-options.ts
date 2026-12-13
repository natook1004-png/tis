export type OptionAnalysisInput = {
  ticker: string;
  expiry?: string; // ISO date string
  strike?: number;
  type?: "call" | "put";
};

export type GammaResult = {
  gamma: number | null;
  quality: "MEASURED" | "UNMEASURED";
  missing?: string[];
};

/** Simple placeholder Gamma calculation – real implementation to be added later */
export function calculateGamma(input: OptionAnalysisInput): GammaResult {
  // In a real implementation we would fetch option chain data and compute Greek.
  // Here we return a deterministic stub for testing purposes.
  if (!input.ticker) {
    return { gamma: null, quality: "UNMEASURED", missing: ["TICKER_REQUIRED"] };
  }
  // deterministic stub: gamma = 0.01 * (strike ?? 100)
  const gamma = 0.01 * (input.strike ?? 100);
  return { gamma, quality: "MEASURED" };
}

export type Level1Result = {
  iv: number | null; // implied volatility
  quality: "MEASURED" | "UNMEASURED";
  missing?: string[];
};

/** Simple placeholder Level‑1 analysis – returns a fixed IV */
export function level1Analysis(input: OptionAnalysisInput): Level1Result {
  if (!input.ticker) {
    return { iv: null, quality: "UNMEASURED", missing: ["TICKER_REQUIRED"] };
  }
  // deterministic stub: iv = 0.2 (20%)
  return { iv: 0.2, quality: "MEASURED" };
}
