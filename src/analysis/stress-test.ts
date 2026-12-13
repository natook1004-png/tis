import type { Bar } from "./bars.js";

export interface StressTestHolding {
  symbol?: string;
  weight: number;
  dailyVolatility?: number;
  dailyReturn?: number;
  bars?: Bar[];
}

export interface PortfolioStressTestInput {
  initialValue?: number;
  holdings?: StressTestHolding[];
  simulations?: number;
}

export interface StressTestHorizonResult {
  days: number;
  expectedValue: number;
  confidence95: {
    lower: number;
    upper: number;
    varAmount: number;
    varPct: number;
  };
  confidence99: {
    lower: number;
    upper: number;
    varAmount: number;
    varPct: number;
  };
}

export interface PortfolioStressTestResult {
  quality: "MEASURED" | "PARTIAL" | "UNMEASURED";
  missing?: string[];
  initialValue: number;
  horizons: {
    days30: StressTestHorizonResult;
    days90: StressTestHorizonResult;
    days365: StressTestHorizonResult;
  };
}

export function runPortfolioStressTest(input: PortfolioStressTestInput): PortfolioStressTestResult {
  const initialValue = typeof input.initialValue === "number" && input.initialValue > 0 ? input.initialValue : 10000;
  const holdings = Array.isArray(input.holdings) ? input.holdings : [];

  if (holdings.length === 0) {
    return {
      quality: "UNMEASURED",
      missing: ["HOLDINGS_REQUIRED"],
      initialValue,
      horizons: {
        days30: emptyHorizon(30, initialValue),
        days90: emptyHorizon(90, initialValue),
        days365: emptyHorizon(365, initialValue),
      },
    };
  }

  let totalWeight = 0;
  let weightedMu = 0;
  let weightedVar = 0;

  for (const h of holdings) {
    const w = typeof h.weight === "number" && h.weight > 0 ? h.weight : 0;
    if (w <= 0) continue;
    totalWeight += w;

    let mu = 0;
    let vol = 0.015;

    if (Array.isArray(h.bars) && h.bars.length > 5) {
      const returns: number[] = [];
      for (let i = 1; i < h.bars.length; i++) {
        const prev = h.bars[i - 1].close;
        const curr = h.bars[i].close;
        if (prev > 0 && curr > 0) {
          returns.push((curr - prev) / prev);
        }
      }
      if (returns.length > 0) {
        const sum = returns.reduce((a, b) => a + b, 0);
        mu = sum / returns.length;
        const variance = returns.reduce((a, b) => a + Math.pow(b - mu, 2), 0) / returns.length;
        vol = Math.sqrt(variance);
      }
    } else {
      if (typeof h.dailyReturn === "number") mu = h.dailyReturn;
      if (typeof h.dailyVolatility === "number" && h.dailyVolatility > 0) vol = h.dailyVolatility;
    }

    weightedMu += w * mu;
    weightedVar += w * w * (vol * vol);
  }

  if (totalWeight <= 0) {
    return {
      quality: "UNMEASURED",
      missing: ["INVALID_WEIGHTS"],
      initialValue,
      horizons: {
        days30: emptyHorizon(30, initialValue),
        days90: emptyHorizon(90, initialValue),
        days365: emptyHorizon(365, initialValue),
      },
    };
  }

  const normMu = weightedMu / totalWeight;
  const normVol = Math.sqrt(weightedVar) / totalWeight;
  const simCount = typeof input.simulations === "number" && input.simulations >= 100 ? Math.min(input.simulations, 5000) : 1000;

  const simulateHorizon = (days: number): StressTestHorizonResult => {
    const finalValues: number[] = [];

    for (let i = 0; i < simCount; i++) {
      let cumReturn = 0;
      for (let d = 0; d < days; d++) {
        const u1 = Math.max(1e-10, pseudoRandom(i * days + d));
        const u2 = pseudoRandom(i * days + d + 99999);
        const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
        cumReturn += normMu + normVol * z;
      }
      finalValues.push(initialValue * Math.exp(cumReturn));
    }

    finalValues.sort((a, b) => a - b);

    const idx1 = Math.floor(simCount * 0.01);
    const idx5 = Math.floor(simCount * 0.05);
    const idx50 = Math.floor(simCount * 0.5);
    const idx95 = Math.floor(simCount * 0.95);
    const idx99 = Math.floor(simCount * 0.99);

    const lower95 = finalValues[idx5];
    const upper95 = finalValues[idx95];
    const lower99 = finalValues[idx1];
    const upper99 = finalValues[idx99];
    const median = finalValues[idx50];

    return {
      days,
      expectedValue: Number(median.toFixed(2)),
      confidence95: {
        lower: Number(lower95.toFixed(2)),
        upper: Number(upper95.toFixed(2)),
        varAmount: Number(Math.max(0, initialValue - lower95).toFixed(2)),
        varPct: Number(((Math.max(0, initialValue - lower95) / initialValue) * 100).toFixed(2)),
      },
      confidence99: {
        lower: Number(lower99.toFixed(2)),
        upper: Number(upper99.toFixed(2)),
        varAmount: Number(Math.max(0, initialValue - lower99).toFixed(2)),
        varPct: Number(((Math.max(0, initialValue - lower99) / initialValue) * 100).toFixed(2)),
      },
    };
  };

  return {
    quality: "MEASURED",
    initialValue,
    horizons: {
      days30: simulateHorizon(30),
      days90: simulateHorizon(90),
      days365: simulateHorizon(365),
    },
  };
}

function emptyHorizon(days: number, initialValue: number): StressTestHorizonResult {
  return {
    days,
    expectedValue: initialValue,
    confidence95: { lower: initialValue, upper: initialValue, varAmount: 0, varPct: 0 },
    confidence99: { lower: initialValue, upper: initialValue, varAmount: 0, varPct: 0 },
  };
}

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed + 1) * 10000;
  return x - Math.floor(x);
}
