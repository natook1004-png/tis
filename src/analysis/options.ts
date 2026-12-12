export interface StrikeRow {
  strike: number;
  callOi: number;
  putOi: number;
  callVolume: number;
  putVolume: number;
  callPrice: number;
  putPrice: number;
  callIv: number;
  putIv: number;
}

export interface OptionAnalysisResult {
  symbol: string;
  underlyingPrice: number;
  maxPain: number;
  totalCallVolume: number;
  totalPutVolume: number;
  totalCallOi: number;
  totalPutOi: number;
  pcrVolume: number | null;
  pcrOi: number | null;
  atmIv: number | null;
  sentiment: "bullish" | "bearish" | "neutral";
  strikes: StrikeRow[];
}

/**
 * 옵션 만기 시 모든 내가격(ITM) 옵션 매수자의 총 가치(페인)가 최소화되는 행사가(Max Pain)를 계산합니다.
 */
export function calculateMaxPain(strikes: StrikeRow[]): number {
  if (!strikes.length) return 0;
  let minPain = Infinity;
  let maxPainStrike = strikes[0].strike;

  for (const target of strikes) {
    const s = target.strike;
    let totalPain = 0;
    for (const row of strikes) {
      if (s > row.strike) {
        totalPain += (s - row.strike) * row.callOi * 100;
      }
      if (s < row.strike) {
        totalPain += (row.strike - s) * row.putOi * 100;
      }
    }
    if (totalPain < minPain) {
      minPain = totalPain;
      maxPainStrike = s;
    }
  }
  return maxPainStrike;
}

/**
 * 옵션 체인 행 목록을 바탕으로 Max Pain, PCR, 감성 지표를 종합 분석합니다.
 */
export function analyzeOptionChain(symbol: string, underlyingPrice: number, strikes: StrikeRow[]): OptionAnalysisResult {
  let totalCallVolume = 0;
  let totalPutVolume = 0;
  let totalCallOi = 0;
  let totalPutOi = 0;

  let minDistance = Infinity;
  let atmIv: number | null = null;

  for (const row of strikes) {
    totalCallVolume += row.callVolume;
    totalPutVolume += row.putVolume;
    totalCallOi += row.callOi;
    totalPutOi += row.putOi;

    const dist = Math.abs(row.strike - underlyingPrice);
    if (dist < minDistance) {
      minDistance = dist;
      atmIv = (row.callIv + row.putIv) / 2;
    }
  }

  const pcrVolume = totalCallVolume > 0 ? Number((totalPutVolume / totalCallVolume).toFixed(3)) : null;
  const pcrOi = totalCallOi > 0 ? Number((totalPutOi / totalCallOi).toFixed(3)) : null;
  const maxPain = calculateMaxPain(strikes);

  let sentiment: "bullish" | "bearish" | "neutral" = "neutral";
  if (pcrOi !== null) {
    if (pcrOi < 0.7) sentiment = "bullish";
    else if (pcrOi > 1.1) sentiment = "bearish";
  }

  return {
    symbol,
    underlyingPrice,
    maxPain,
    totalCallVolume,
    totalPutVolume,
    totalCallOi,
    totalPutOi,
    pcrVolume,
    pcrOi,
    atmIv: atmIv !== null ? Number(atmIv.toFixed(4)) : null,
    sentiment,
    strikes,
  };
}

/**
 * 기초자산 가격을 기준으로 모델링된 합성 옵션 체인 데이터를 생성합니다.
 */
export function generateSyntheticOptionChain(
  _symbol: string,
  underlyingPrice: number,
  baseIv: number = 0.25,
  strikeCount: number = 13,
  stepPct: number = 0.02
): StrikeRow[] {
  const rows: StrikeRow[] = [];
  const step = Math.max(1, Math.round(underlyingPrice * stepPct * 10) / 10);
  const half = Math.floor(strikeCount / 2);
  const centerStrike = Math.round(underlyingPrice / step) * step;

  for (let i = -half; i <= half; i++) {
    const strike = Number((centerStrike + i * step).toFixed(2));
    const moneyness = strike / underlyingPrice;
    
    // Volatility Smile/Skew modeling
    const skewFactor = moneyness < 1 ? Math.pow(1 - moneyness, 1.5) * 0.4 : Math.pow(moneyness - 1, 1.5) * 0.2;
    const callIv = Number((baseIv + skewFactor * 0.8).toFixed(4));
    const putIv = Number((baseIv + skewFactor * 1.2).toFixed(4));

    // Intrinsic and Extrinsic Value modeling
    const callIntrinsic = Math.max(0, underlyingPrice - strike);
    const putIntrinsic = Math.max(0, strike - underlyingPrice);
    const timeVal = underlyingPrice * baseIv * 0.08 * Math.exp(-Math.pow(moneyness - 1, 2) * 20);

    const callPrice = Number((callIntrinsic + timeVal).toFixed(2));
    const putPrice = Number((putIntrinsic + timeVal).toFixed(2));

    // Realistic OI / Volume distribution centered around strikes
    const oiWeight = Math.exp(-Math.pow(i / 3.5, 2));
    const callOi = Math.round((1200 + 4500 * oiWeight * (strike >= underlyingPrice ? 1.3 : 0.7)));
    const putOi = Math.round((1000 + 4200 * oiWeight * (strike <= underlyingPrice ? 1.4 : 0.6)));
    const callVolume = Math.round(callOi * (0.2 + 0.15 * Math.sin(strike)));
    const putVolume = Math.round(putOi * (0.18 + 0.12 * Math.cos(strike)));

    rows.push({
      strike,
      callOi,
      putOi,
      callVolume,
      putVolume,
      callPrice,
      putPrice,
      callIv,
      putIv,
    });
  }

  return rows;
}
