import { describe, expect, it } from "vitest";
import { ANALYSIS_RUN_COOLDOWN_MS, reserveAnalysisRun, runAnalysisOnly } from "../src/jobs/analysis.js";
import { handleRequest } from "../src/server.js";
import { asWorkerEnv, countingBroker, testEnv } from "./helpers.js";

const started = new Date("2026-11-24T00:00:00.000Z");

describe("on-demand analysis", () => {
  it("keeps the on-demand job from naming an order API", () => {
    const source = `${runAnalysisOnly.toString()}\n${reserveAnalysisRun.toString()}`;
    expect(source).toContain("run(");
    expect(source).not.toMatch(/placeOrder|submitOrder|runAutoTrade|handleScheduled|createKiwoom|armedBroker/);
  });

  it("requires a key, then runs analysis without orders even when paper trading is armed", async () => {
    const env = armedEnv();
    const broker = countingBroker();
    let calls = 0;
    const runAnalysis = async () => {
      calls += 1;
      return { macro: true, signalsUpdated: 2, warmed: 1 };
    };
    const denied = await handleRequest(new Request("https://tis.example/api/analysis/run", { method: "POST" }), asWorkerEnv(env), { broker, now: started, runAnalysis });
    expect(denied.status).toBe(401);
    expect(((await denied.json()) as { orderPlaced: boolean }).orderPlaced).toBe(false);
    const wrong = await handleRequest(authed("nope"), asWorkerEnv(env), { broker, now: started, runAnalysis });
    expect(wrong.status).toBe(401);
    expect(calls).toBe(0);
    expect(broker.orders).toEqual([]);

    const ok = await handleRequest(authed("read-key-test"), asWorkerEnv(env), { broker, now: started, runAnalysis });
    const body = (await ok.json()) as {
      analysisOnly: boolean;
      orderPlaced: boolean;
      ordersAttempted: number;
      signalsUpdated: number;
      warmed: number;
      tradingMode: string;
      halted: boolean;
      tradeExecution: boolean;
      macro: boolean;
    };
    expect(ok.status).toBe(200);
    expect(calls).toBe(1);
    expect(body.analysisOnly).toBe(true);
    expect(body.orderPlaced).toBe(false);
    expect(body.ordersAttempted).toBe(0);
    expect(body.signalsUpdated).toBe(2);
    expect(body.warmed).toBe(1);
    expect(body.macro).toBe(true);
    expect(body.tradingMode).toBe("paper");
    expect(body.halted).toBe(false);
    expect(body.tradeExecution).toBe(true);
    expect(broker.orders).toEqual([]);
    expect(JSON.stringify(body)).not.toContain("orderId");
  });

  it("accepts the trade key on the read scope and still places no order", async () => {
    const env = armedEnv();
    const broker = countingBroker();
    const response = await handleRequest(authed("trade-key-test"), asWorkerEnv(env), {
      broker,
      now: started,
      runAnalysis: async () => ({ macro: false, signalsUpdated: 0, warmed: 0 }),
    });
    const body = (await response.json()) as { orderPlaced: boolean; ordersAttempted: number; analysisOnly: boolean; macro: boolean };
    expect(response.status).toBe(200);
    expect(body.analysisOnly).toBe(true);
    expect(body.orderPlaced).toBe(false);
    expect(body.ordersAttempted).toBe(0);
    expect(body.macro).toBe(false);
    expect(broker.orders).toEqual([]);
  });

  it("cools down repeated runs and does not call the job again", async () => {
    const env = armedEnv();
    const broker = countingBroker();
    let calls = 0;
    const runAnalysis = async () => {
      calls += 1;
      return { macro: true, signalsUpdated: 1, warmed: 0 };
    };
    const deps = { broker, now: started, runAnalysis };
    const first = await handleRequest(authed("read-key-test"), asWorkerEnv(env), deps);
    expect(first.status).toBe(200);
    const second = await handleRequest(authed("read-key-test"), asWorkerEnv(env), deps);
    const cooled = (await second.json()) as { error: string; retryAfterSec: number; messageKo: string; orderPlaced: boolean; ordersAttempted: number };
    expect(second.status).toBe(429);
    expect(second.headers.get("retry-after")).toBe(String(cooled.retryAfterSec));
    expect(cooled.error).toBe("ANALYSIS_COOLDOWN");
    expect(cooled.retryAfterSec).toBe(ANALYSIS_RUN_COOLDOWN_MS / 1000);
    expect(cooled.messageKo).toContain("다시 실행");
    expect(cooled.orderPlaced).toBe(false);
    expect(cooled.ordersAttempted).toBe(0);
    expect(calls).toBe(1);
    expect(broker.orders).toEqual([]);

    const later = await handleRequest(authed("read-key-test"), asWorkerEnv(env), {
      broker,
      now: new Date(started.getTime() + ANALYSIS_RUN_COOLDOWN_MS),
      runAnalysis,
    });
    expect(later.status).toBe(200);
    expect(calls).toBe(2);
    expect(broker.orders).toEqual([]);
  });

  it("keeps the cooldown after a failed job and still does not order", async () => {
    const env = armedEnv();
    const broker = countingBroker();
    let calls = 0;
    const runAnalysis = async () => {
      calls += 1;
      throw new Error("feed down");
    };
    const failed = await handleRequest(authed("read-key-test"), asWorkerEnv(env), { broker, now: started, runAnalysis });
    const failedBody = (await failed.json()) as { error: string; orderPlaced: boolean };
    expect(failed.status).toBe(500);
    expect(failedBody.error).toBe("INTERNAL");
    expect(failedBody.orderPlaced).toBe(false);
    const again = await handleRequest(authed("read-key-test"), asWorkerEnv(env), { broker, now: started, runAnalysis });
    expect(again.status).toBe(429);
    expect(calls).toBe(1);
    expect(broker.orders).toEqual([]);
  });

  it("does not spend the cooldown on GET or on a rejected key", async () => {
    const env = armedEnv();
    let calls = 0;
    const runAnalysis = async () => {
      calls += 1;
      return { macro: true, signalsUpdated: 0, warmed: 0 };
    };
    const get = await handleRequest(new Request("https://tis.example/api/analysis/run", { headers: { authorization: "Bearer read-key-test" } }), asWorkerEnv(env), { now: started, runAnalysis });
    expect(get.status).toBe(404);
    const open = await handleRequest(authed("read-key-test"), asWorkerEnv(env), { now: started, runAnalysis });
    expect(open.status).toBe(200);
    expect(calls).toBe(1);
  });

  it("blocks inside the window and allows a run exactly at the cooldown", async () => {
    const env = testEnv();
    const t0 = started.getTime();
    expect((await reserveAnalysisRun(env.TIS_CACHE, t0)).allowed).toBe(true);
    const blocked = await reserveAnalysisRun(env.TIS_CACHE, t0 + ANALYSIS_RUN_COOLDOWN_MS - 1);
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) expect(blocked.retryAfterSec).toBe(1);
    expect((await reserveAnalysisRun(env.TIS_CACHE, t0 + ANALYSIS_RUN_COOLDOWN_MS)).allowed).toBe(true);
    const fresh = testEnv();
    const outcome = await runAnalysisOnly(fresh, t0, async () => ({ macro: true, signalsUpdated: 3, warmed: 2 }));
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.signalsUpdated).toBe(3);
      expect(outcome.ordersAttempted).toBe(0);
      expect(outcome.orderPlaced).toBe(false);
    }
    const held = await runAnalysisOnly(fresh, t0 + 1_000, async () => {
      throw new Error("cooldown should hold");
    });
    expect(held.ok).toBe(false);
  });
});

function armedEnv() {
  return testEnv({
    TRADING_MODE: "paper",
    TRADING_HALT: "false",
    STRATEGY_ENABLED: "true",
    STRATEGY_256: "true",
    STRATEGY_ALPHA: "true",
    STRATEGY_SYMBOLS: "BTCUSDT,ETHUSDT",
    TICKER_ALLOWLIST: "BTCUSDT,ETHUSDT",
    STRATEGY_ORDER_QTY: "0.001",
  });
}

function authed(key: string): Request {
  return new Request("https://tis.example/api/analysis/run", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: "{}",
  });
}
