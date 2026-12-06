import { describe, expect, it } from "vitest";
import type { Bar } from "../src/analysis/bars.js";
import { runAnalysisCron } from "../src/jobs/analysis.js";
import { buildMacroPanel } from "../src/macro/panel.js";
import { classifyCurve, classifyDrawdown, classifyHighYield, classifyLiquidityChange, classifyUsdKrwChange, classifyVix, overallRegime } from "../src/macro/regime.js";
import { drawdownFromBars, netLiquidityMillions, parseFredCsv } from "../src/macro/series.js";
import { evaluateMaturedSignals, recordSignals, signalStats } from "../src/signals/book.js";
import { evaluateHorizons, horizonStats } from "../src/signals/outcomes.js";
import { isRecordable, whyFromReversal, whyFromTis5 } from "../src/signals/why.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, testEnv } from "./helpers.js";

describe("macro regime", () => {
  it("classifies documented thresholds and ignores missing inputs", () => {
    expect(classifyVix(12)).toBe("risk-on");
    expect(classifyVix(20)).toBe("neutral");
    expect(classifyVix(30)).toBe("risk-off");
    expect(classifyVix(null)).toBe("UNMEASURED");
    expect(classifyCurve(-0.4)).toBe("risk-off");
    expect(classifyCurve(0.2)).toBe("neutral");
    expect(classifyCurve(0.8)).toBe("risk-on");
    expect(classifyHighYield(3)).toBe("risk-on");
    expect(classifyHighYield(7)).toBe("risk-off");
    expect(classifyLiquidityChange(1.5)).toBe("risk-on");
    expect(classifyLiquidityChange(-2)).toBe("risk-off");
    expect(classifyDrawdown(-3)).toBe("risk-on");
    expect(classifyDrawdown(-20)).toBe("risk-off");
    expect(classifyUsdKrwChange(-1.5)).toBe("risk-on");
    expect(classifyUsdKrwChange(2)).toBe("risk-off");
    const overall = overallRegime(["risk-on", "risk-off", "UNMEASURED"]);
    expect(overall.score).toBe(0);
    expect(overall.label).toBe("neutral");
    expect(overall.quality).toBe("PARTIAL");
    expect(overallRegime(["UNMEASURED"]).score).toBeNull();
  });

  it("does not treat a FRED missing marker as zero and converts RRP units", () => {
    const observations = parseFredCsv("DATE,VIXCLS\n2026-01-01,.\n2026-01-02,18\n2026-01-03,16\n");
    expect(observations.map((item) => item.value)).toEqual([18, 16]);
    expect(netLiquidityMillions(1_000_000, 100_000, 500)).toBe(1_000_000 - 100_000 - 500_000);
  });

  it("builds a partial panel when only some sources respond", async () => {
    const env = testEnv();
    const panel = await buildMacroPanel(env, mockFred(), async (symbol) => (symbol === "^GSPC" ? risingBars(300, 100) : []));
    const vix = panel.indicators.find((item) => item.id === "vix");
    const hy = panel.indicators.find((item) => item.id === "hySpread");
    const spx = panel.indicators.find((item) => item.id === "spxDrawdown");
    const net = panel.indicators.find((item) => item.id === "netLiquidity");
    expect(vix?.value).toBe(16);
    expect(vix?.source).toContain("fred-csv");
    expect(hy?.value).toBeNull();
    expect(hy?.quality).toBe("UNMEASURED");
    expect(spx?.value).not.toBeNull();
    expect(net?.value).toBeNull();
    expect(panel.feedsAutoTrading).toBe(false);
    expect(JSON.stringify(panel)).not.toContain("secret-fred");
  });

  it("uses the 52-week high, not a zero drawdown, when price is at the high", () => {
    const stats = drawdownFromBars(risingBars(260, 50));
    expect(stats.drawdown52wPct).toBe(0);
    expect(stats.drawdownHistoryPct).toBe(0);
    expect(drawdownFromBars(risingBars(10, 50)).drawdown52wPct).toBeNull();
  });
});

describe("why cards and hit rate", () => {
  it("explains a measured TIS5 score and a confirmed 256 reversal", () => {
    const tis = whyFromTis5("NVDA", "2026-11-12", 100, {
      score: 72,
      quality: "MEASURED",
      componentScores: { comprehensiveV4: 80, upsideV2: 70, upsidePct: 20, momentum: 60, technical: 55, macro: 50 },
      missing: [],
    });
    expect(tis.summaryKo).toContain("72");
    expect(tis.components.find((item) => item.id === "momentum")?.value).toBe(60);
    const missing = whyFromTis5("NVDA", "2026-11-12", 100, {
      score: null,
      quality: "UNMEASURED",
      componentScores: { comprehensiveV4: null, upsideV2: null, upsidePct: null, momentum: null, technical: null, macro: null },
      missing: ["momentum"],
    });
    expect(missing.score).toBeNull();
    expect(isRecordable(missing)).toBe(false);
    const reversal = whyFromReversal("NVDA", 100, {
      signal: "REVERSAL_CONFIRMED",
      quality: "MEASURED",
      checks: { reversalStack: true, base: true, flatOrRising112: true, reclaim: true, volume: true },
      metrics: { ma112: 90, base20RangePct: 8, volumeRatio: 1.4 },
      dataAsOf: "2026-11-12T00:00:00.000Z",
    });
    expect(reversal.summaryKo).toContain("확인");
    expect(reversal.score).toBe(100);
    expect(reversal.components.every((item) => item.passed === true)).toBe(true);
  });

  it("marks a horizon pending until enough trading days exist, then a positive close as a hit", () => {
    const bars = risingBars(10, 100).map((bar, index) => ({ ...bar, date: new Date(Date.UTC(2026, 0, 2 + index)).toISOString() }));
    const early = evaluateHorizons(100, "2026-01-01", bars);
    expect(early.find((item) => item.horizon === 5)?.status).toBe("measured");
    expect(early.find((item) => item.horizon === 5)?.hit).toBe(true);
    expect(early.find((item) => item.horizon === 20)?.status).toBe("pending");
    expect(early.find((item) => item.horizon === 20)?.returnPct).toBeNull();
    const down = evaluateHorizons(100, "2026-01-01", fallingBars(8, 100));
    expect(down.find((item) => item.horizon === 5)?.hit).toBe(false);
    expect(down.find((item) => item.horizon === 5)?.maePct).toBeLessThan(0);
    expect(horizonStats(early.filter((item) => item.horizon === 20)).hitRate).toBeNull();
  });

  it("stores a signal once and lets the analysis cron fill a matured horizon without trading", async () => {
    const env = testEnv();
    const card = whyFromTis5("NVDA", "2026-01-01", 100, {
      score: 70,
      quality: "MEASURED",
      componentScores: { comprehensiveV4: 70, upsideV2: 70, upsidePct: 10, momentum: 70, technical: 70, macro: 70 },
      missing: [],
    });
    await recordSignals(env, [card, card]);
    const bars = risingBars(30, 100).map((bar, index) => ({ ...bar, date: new Date(Date.UTC(2026, 0, 2 + index)).toISOString() }));
    const cron = await runAnalysisCron(env, mockFred(), async () => bars);
    expect(cron.signalsUpdated).toBe(1);
    const stats = await signalStats(env);
    expect(stats.byType.tis5.byHorizon["5"].count).toBe(1);
    expect(stats.byType.tis5.byHorizon["5"].hitRate).toBe(1);
    expect(stats.byType.tis5.byHorizon["60"].hitRate).toBeNull();
    expect(stats.orderPlaced).toBe(false);
    const again = await evaluateMaturedSignals(env, async () => bars);
    expect(again.updated).toBe(0);
  });

  it("serves recent why cards only with the read key", async () => {
    const env = testEnv();
    const card = whyFromReversal("NVDA", 100, {
      signal: "REVERSAL_WATCH",
      quality: "PARTIAL",
      checks: { reversalStack: true, base: true, flatOrRising112: true, reclaim: false, volume: true },
      metrics: { volumeRatio: 1.3, base20RangePct: 10, ma112: 80 },
      dataAsOf: "2026-11-12",
    });
    await recordSignals(env, [card]);
    // 키 없이 보기는 허용(2026-12-06), 틀린 키는 거절
    const anon = await handleRequest(new Request("https://tis.example/api/signals/recent"), asWorkerEnv(env));
    expect(anon.status).toBe(200);
    const denied = await handleRequest(new Request("https://tis.example/api/signals/recent", { headers: { authorization: "Bearer wrong" } }), asWorkerEnv(env));
    expect(denied.status).toBe(401);
    const recent = await handleRequest(new Request("https://tis.example/api/signals/recent", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env));
    const body = (await recent.json()) as { signals: { summaryKo: string; type: string }[]; orderPlaced: boolean };
    expect(body.signals[0]?.type).toBe("reversal256");
    expect(body.signals[0]?.summaryKo).toContain("관찰");
    expect(body.orderPlaced).toBe(false);
  });
});

function mockFred(): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("secret-fred")) throw new Error("key leaked into request log");
    if (url.includes("VIXCLS")) return new Response("DATE,VIXCLS\n2026-11-11,18\n2026-11-12,16\n2026-11-13,.\n");
    return new Response("missing", { status: 404 });
  }) as typeof fetch;
}

function risingBars(count: number, start: number): Bar[] {
  return Array.from({ length: count }, (_, index) => {
    const close = start + index;
    return { date: new Date(Date.UTC(2024, 0, 1 + index)).toISOString(), open: close, high: close, low: close - 0.2, close, volume: 1 };
  });
}

function fallingBars(count: number, start: number): Bar[] {
  return Array.from({ length: count }, (_, index) => {
    const close = start - index;
    return { date: new Date(Date.UTC(2026, 0, 2 + index)).toISOString(), open: close, high: close, low: close - 1, close, volume: 1 };
  });
}
