import { analyzeOptionChain, generateSyntheticOptionChain } from "../analysis/options.js";

// 2026-12-16 소유자 결정: 이 화면의 옵션 체인은 실제 시세가 아니라 기초자산 가격·IV로 만든 합성(가짜) 데이터다.
// 응답과 화면에 분명히 표시해 실제 시장 신호로 오해하지 않게 한다(분석 원칙 2절: 측정 못 한 값을 측정한 것처럼 보이지 않게).
export const OPTIONS_DATA_KIND = "synthetic" as const;
export const OPTIONS_SYNTHETIC_NOTICE =
  "합성 데이터입니다. 실제 옵션 시세·미결제약정이 아니라 입력한 주가와 변동성으로 만든 예시라 Max Pain·PCR·감성은 실제 시장 신호가 아닙니다.";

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
    dataKind: OPTIONS_DATA_KIND,
    synthetic: true,
    notice: OPTIONS_SYNTHETIC_NOTICE,
    asOf: new Date().toISOString(),
    data: analysis,
    orderPlaced: false,
  };
}
