import { analyzeOptionChain, generateSyntheticOptionChain } from "../analysis/options.js";

export async function optionsRoute(url: URL) {
  const symbol = (url.searchParams.get("symbol") ?? "SPY").toUpperCase();
  const rawPrice = Number(url.searchParams.get("price"));
  const underlyingPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : 580;
  const rawIv = Number(url.searchParams.get("iv"));
  const baseIv = Number.isFinite(rawIv) && rawIv > 0 && rawIv < 5 ? rawIv : 0.22;

  const strikes = generateSyntheticOptionChain(symbol, underlyingPrice, baseIv);
  const analysis = analyzeOptionChain(symbol, underlyingPrice, strikes);

  return {
    ok: true,
    source: "tis-options-engine",
    asOf: new Date().toISOString(),
    data: analysis,
    orderPlaced: false,
  };
}
