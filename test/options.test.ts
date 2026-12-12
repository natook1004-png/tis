import { describe, it, expect } from "vitest";
import {
  calculateMaxPain,
  analyzeOptionChain,
  generateSyntheticOptionChain,
  type StrikeRow,
} from "../src/analysis/options.js";
import { optionsRoute } from "../src/options/route.js";

describe("옵션 데이터 분석 및 Max Pain 계산", () => {
  it("행사가 목록에서 총 페인이 최소인 Max Pain 행사가를 올바르게 산출한다", () => {
    const sampleStrikes: StrikeRow[] = [
      { strike: 90, callOi: 100, putOi: 1000, callVolume: 10, putVolume: 100, callPrice: 12, putPrice: 1, callIv: 0.2, putIv: 0.2 },
      { strike: 100, callOi: 500, putOi: 500, callVolume: 50, putVolume: 50, callPrice: 4, putPrice: 4, callIv: 0.2, putIv: 0.2 },
      { strike: 110, callOi: 1200, putOi: 100, callVolume: 120, putVolume: 10, callPrice: 1, putPrice: 12, callIv: 0.2, putIv: 0.2 },
    ];

    const maxPain = calculateMaxPain(sampleStrikes);
    expect(maxPain).toBe(100);
  });

  it("PCR 및 시장 감성을 정상적으로 계산한다", () => {
    const sampleStrikes: StrikeRow[] = [
      { strike: 100, callOi: 1000, putOi: 500, callVolume: 400, putVolume: 200, callPrice: 5, putPrice: 5, callIv: 0.2, putIv: 0.2 },
    ];
    const res = analyzeOptionChain("TEST", 100, sampleStrikes);
    expect(res.totalCallOi).toBe(1000);
    expect(res.totalPutOi).toBe(500);
    expect(res.pcrOi).toBe(0.5);
    expect(res.sentiment).toBe("bullish");
    expect(res.pcrVolume).toBe(0.5);
  });

  it("합성 옵션 체인을 주어진 기초자산 가격 주위로 생성한다", () => {
    const chain = generateSyntheticOptionChain("AAPL", 200, 0.25, 11);
    expect(chain.length).toBe(11);
    expect(chain.some((row) => row.strike === 200)).toBe(true);
    expect(chain.every((row) => row.callOi > 0 && row.putOi > 0)).toBe(true);
  });

  it("optionsRoute가 JSON 응답을 정상 제공한다", async () => {
    const url = new URL("http://localhost/api/options?symbol=NVDA&price=140&iv=0.35");
    const outcome = await optionsRoute(url);
    expect(outcome.ok).toBe(true);
    expect(outcome.data.symbol).toBe("NVDA");
    expect(outcome.data.underlyingPrice).toBe(140);
    expect(outcome.data.strikes.length).toBeGreaterThan(0);
    expect(outcome.orderPlaced).toBe(false);
  });
});
