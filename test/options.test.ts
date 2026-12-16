import { describe, it, expect } from "vitest";
import {
  calculateMaxPain,
  analyzeOptionChain,
  generateSyntheticOptionChain,
  type StrikeRow,
} from "../src/analysis/options.js";
import { optionsRoute, OPTIONS_SYNTHETIC_NOTICE } from "../src/options/route.js";
import { optionsPageResponse } from "../src/options/page.js";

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

  it("옵션 응답은 합성 데이터임을 표시한다(실제 시세로 오해 방지)", async () => {
    const outcome = await optionsRoute(new URL("http://localhost/api/options?symbol=SPY"));
    expect(outcome.dataKind).toBe("synthetic");
    expect(outcome.synthetic).toBe(true);
    expect(outcome.notice).toBe(OPTIONS_SYNTHETIC_NOTICE);
    expect(outcome.notice).toContain("합성 데이터");
  });

  it("옵션 화면은 LIVE 대신 합성 데이터 표시와 안내 띠를 보여 준다", async () => {
    const html = await optionsPageResponse().text();
    expect(html).not.toContain(">LIVE<");
    expect(html).toContain("합성 데이터");
    expect(html).toContain('id="syntheticBanner"');
  });
});
