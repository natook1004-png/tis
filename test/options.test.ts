import { describe, expect, it } from "vitest";
import { cdfNormal, calculateGreeks, calculateMaxPain, scanLiveOptions, type OptionContract } from "../src/analysis/options.js";

describe("Real-time Options Scanner", () => {
  it("calculates normal cumulative distribution function", () => {
    expect(cdfNormal(0)).toBeCloseTo(0.5, 4);
    expect(cdfNormal(1.96)).toBeCloseTo(0.975, 2);
  });

  it("calculates option greeks correctly", () => {
    const greeks = calculateGreeks("call", 100, 100, 0.25, 0.05, 0.2);
    expect(greeks.delta).toBeGreaterThan(0.4);
    expect(greeks.delta).toBeLessThan(0.6);
    expect(greeks.gamma).toBeGreaterThan(0);
    expect(greeks.theta).toBeLessThan(0);
    expect(greeks.vega).toBeGreaterThan(0);
  });

  it("calculates Max Pain price accurately", () => {
    const contracts: OptionContract[] = [
      { symbol: "OPT1", underlying: "SPY", type: "call", strike: 100, expiry: "2026-12-31", price: 5, bid: 4.9, ask: 5.1, volume: 100, openInterest: 1000 },
      { symbol: "OPT2", underlying: "SPY", type: "put", strike: 110, expiry: "2026-12-31", price: 5, bid: 4.9, ask: 5.1, volume: 100, openInterest: 1000 },
    ];
    const maxPain = calculateMaxPain(contracts, [90, 100, 105, 110, 120]);
    expect(maxPain).toBe(105);
  });

  it("scans options chain and identifies unusual option activity", () => {
    const contracts: OptionContract[] = [
      { symbol: "C100", underlying: "AAPL", type: "call", strike: 150, expiry: "2026-12-31", price: 3, bid: 2.9, ask: 3.1, volume: 500, openInterest: 100, iv: 30 },
      { symbol: "P100", underlying: "AAPL", type: "put", strike: 150, expiry: "2026-12-31", price: 3, bid: 2.9, ask: 3.1, volume: 200, openInterest: 200, iv: 30 },
    ];
    const scan = scanLiveOptions("AAPL", 150, contracts);
    expect(scan.underlying).toBe("AAPL");
    expect(scan.totalCallVolume).toBe(500);
    expect(scan.totalPutVolume).toBe(200);
    expect(scan.pcrVolume).toBe(0.4);
    expect(scan.unusualActivity.length).toBe(1);
    expect(scan.unusualActivity[0].symbol).toBe("C100");
  });
});
