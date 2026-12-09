export interface OptionContract {
  symbol: string;
  underlying: string;
  type: "call" | "put";
  strike: number;
  expiry: string;
  price: number;
  bid: number;
  ask: number;
  volume: number;
  openInterest: number;
  iv?: number;
  delta?: number;
  gamma?: number;
  theta?: number;
  vega?: number;
}

export interface OptionScanSummary {
  underlying: string;
  underlyingPrice: number;
  totalCallVolume: number;
  totalPutVolume: number;
  totalCallOI: number;
  totalPutOI: number;
  pcrVolume: number;
  pcrOI: number;
  maxPainPrice: number | null;
  unusualActivity: OptionContract[];
  topGainers: OptionContract[];
  scannedAt: string;
}

export function cdfNormal(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const prob =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x >= 0 ? 1 - prob : prob;
}

export function calculateGreeks(
  type: "call" | "put",
  spot: number,
  strike: number,
  timeToYears: number,
  rate: number,
  volatility: number
): { delta: number; gamma: number; theta: number; vega: number } {
  if (spot <= 0 || strike <= 0 || timeToYears <= 0 || volatility <= 0) {
    return { delta: 0, gamma: 0, theta: 0, vega: 0 };
  }
  const d1 =
    (Math.log(spot / strike) + (rate + (volatility * volatility) / 2) * timeToYears) /
    (volatility * Math.sqrt(timeToYears));
  const d2 = d1 - volatility * Math.sqrt(timeToYears);
  const pdfD1 = (1 / Math.sqrt(2 * Math.PI)) * Math.exp((-d1 * d1) / 2);

  const delta = type === "call" ? cdfNormal(d1) : cdfNormal(d1) - 1;
  const gamma = pdfD1 / (spot * volatility * Math.sqrt(timeToYears));
  const vega = (spot * pdfD1 * Math.sqrt(timeToYears)) / 100;

  let theta = 0;
  if (type === "call") {
    theta =
      (-((spot * pdfD1 * volatility) / (2 * Math.sqrt(timeToYears))) -
        rate * strike * Math.exp(-rate * timeToYears) * cdfNormal(d2)) /
      365;
  } else {
    theta =
      (-((spot * pdfD1 * volatility) / (2 * Math.sqrt(timeToYears))) +
        rate * strike * Math.exp(-rate * timeToYears) * cdfNormal(-d2)) /
      365;
  }

  return {
    delta: Number(delta.toFixed(4)),
    gamma: Number(gamma.toFixed(4)),
    theta: Number(theta.toFixed(4)),
    vega: Number(vega.toFixed(4)),
  };
}

export function calculateMaxPain(contracts: OptionContract[], strikes: number[]): number | null {
  if (contracts.length === 0 || strikes.length === 0) return null;
  let minPain = Infinity;
  let maxPainPrice = strikes[0];

  for (const s of strikes) {
    let totalPain = 0;
    for (const c of contracts) {
      if (c.type === "call" && s > c.strike) {
        totalPain += (s - c.strike) * c.openInterest;
      } else if (c.type === "put" && s < c.strike) {
        totalPain += (c.strike - s) * c.openInterest;
      }
    }
    if (totalPain < minPain) {
      minPain = totalPain;
      maxPainPrice = s;
    }
  }
  return maxPainPrice;
}

export function scanLiveOptions(
  underlying: string,
  underlyingPrice: number,
  contracts: OptionContract[]
): OptionScanSummary {
  let totalCallVol = 0;
  let totalPutVol = 0;
  let totalCallOI = 0;
  let totalPutOI = 0;

  const enrichedContracts: OptionContract[] = contracts.map((c) => {
    const daysToExpiry = Math.max(
      1,
      Math.ceil((new Date(c.expiry).getTime() - Date.now()) / (1000 * 3600 * 24))
    );
    const timeToYears = daysToExpiry / 365;
    const greeks = calculateGreeks(
      c.type,
      underlyingPrice,
      c.strike,
      timeToYears,
      0.04,
      (c.iv ?? 25) / 100
    );

    if (c.type === "call") {
      totalCallVol += c.volume;
      totalCallOI += c.openInterest;
    } else {
      totalPutVol += c.volume;
      totalPutOI += c.openInterest;
    }

    return {
      ...c,
      delta: c.delta ?? greeks.delta,
      gamma: c.gamma ?? greeks.gamma,
      theta: c.theta ?? greeks.theta,
      vega: c.vega ?? greeks.vega,
    };
  });

  const pcrVolume = totalCallVol > 0 ? Number((totalPutVol / totalCallVol).toFixed(2)) : 0;
  const pcrOI = totalCallOI > 0 ? Number((totalPutOI / totalCallOI).toFixed(2)) : 0;

  const strikes = Array.from(new Set(contracts.map((c) => c.strike))).sort((a, b) => a - b);
  const maxPainPrice = calculateMaxPain(enrichedContracts, strikes);

  const unusualActivity = enrichedContracts.filter(
    (c) => c.volume >= 100 && (c.openInterest === 0 || c.volume / c.openInterest >= 2)
  );

  return {
    underlying: underlying.toUpperCase(),
    underlyingPrice,
    totalCallVolume: totalCallVol,
    totalPutVolume: totalPutVol,
    totalCallOI,
    totalPutOI,
    pcrVolume,
    pcrOI,
    maxPainPrice,
    unusualActivity,
    topGainers: [...enrichedContracts].sort((a, b) => b.volume - a.volume).slice(0, 5),
    scannedAt: new Date().toISOString(),
  };
}
