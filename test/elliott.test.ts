import { describe, expect, it } from "vitest";
import type { Bar } from "../src/analysis/bars.js";
import { analyzeElliott, findPivots, zigzagThreshold } from "../src/analysis/elliott.js";
import { ELLIOTT_HTML } from "../src/elliott-page.js";
import { handleRequest } from "../src/server.js";
import { testEnv } from "./helpers.js";

/** 정해 둔 꼭짓점을 직선으로 잇고 작은 흔들림을 더한 일봉. 꼭짓점 사이 길이는 같다. */
function path(points: number[], legBars = 30, wiggle = 0.004): Bar[] {
  const bars: Bar[] = [];
  const start = Date.UTC(2025, 0, 1);
  let index = 0;
  for (let leg = 0; leg < points.length - 1; leg += 1) {
    const a = points[leg] as number;
    const b = points[leg + 1] as number;
    for (let step = leg === 0 ? 0 : 1; step <= legBars; step += 1) {
      const t = step / legBars;
      const mid = a + (b - a) * t;
      const close = mid * (1 + (index % 2 === 0 ? wiggle : -wiggle) * (step === 0 || step === legBars ? 0 : 1));
      const open = bars.at(-1)?.close ?? close;
      bars.push({
        date: new Date(start + index * 86_400_000).toISOString(),
        open,
        high: Math.max(open, close) * 1.003,
        low: Math.min(open, close) * 0.997,
        close,
        volume: 1_000_000,
      });
      index += 1;
    }
  }
  return bars;
}

describe("elliott zigzag", () => {
  it("finds the swing highs and lows of a clean path", () => {
    const bars = path([100, 160, 125, 260, 220, 300]);
    const threshold = zigzagThreshold(bars);
    expect(threshold).not.toBeNull();
    const pivots = findPivots(bars, 0.08);
    expect(pivots.map((p) => p.kind)).toEqual(["L", "H", "L", "H", "L", "H"]);
    expect(pivots.at(-1)?.provisional).toBe(true);
    expect(pivots[1]?.price).toBeCloseTo(160 * 1.003, 0);
  });
});

describe("elliott candidates", () => {
  it("counts a textbook up impulse and gives an invalidation price", () => {
    // 1파 100→160, 2파 61.8% 되돌림, 3파 1.618배, 4파 38.2%, 5파 진행
    const w1 = 60;
    const p2 = 160 - w1 * 0.618;
    const p3 = p2 + w1 * 1.618;
    const p4 = p3 - (p3 - p2) * 0.382;
    const result = analyzeElliott(path([100, 160, p2, p3, p4, p4 + w1 * 0.8], 40));
    expect(result.quality).toBe("MEASURED");
    const top = result.candidates[0];
    expect(top?.kind).toBe("impulse");
    expect(top?.points.map((p) => p.label)).toEqual(["0", "1", "2", "3", "4", "5"]);
    expect(top?.stage).toContain("5파 진행");
    expect(top?.rules.some((rule) => rule.status === "fail")).toBe(false);
    expect(top?.invalidation.price).toBeCloseTo(p4 * 0.997, 0);
    expect(top?.confidence).toBeGreaterThan(50);
    expect(top?.confidence).toBeLessThanOrEqual(90);
  });

  it("drops an impulse count whose wave 4 overlaps wave 1", () => {
    // 4파(150)가 1파 끝(160) 아래로 내려옴
    const result = analyzeElliott(path([100, 160, 125, 230, 150, 210]));
    const fiveWave = result.candidates.find((c) => c.kind === "impulse" && c.points.length === 6);
    expect(fiveWave).toBeUndefined();
    expect(result.rejected).toBeGreaterThan(0);
  });

  it("drops a count whose wave 2 breaks the start of wave 1", () => {
    const result = analyzeElliott(path([100, 160, 90, 200]));
    expect(result.candidates.find((c) => c.kind === "impulse" && c.points[0]?.price !== undefined && c.points.length === 4 && c.points[0].price > 99)).toBeUndefined();
  });

  it("lowers a count whose wave 2 is far shorter in time than wave 1", () => {
    const bars = path([100, 160, 125, 230, 200, 260], 40);
    const base = analyzeElliott(bars).candidates.find((c) => c.kind === "impulse" && c.points.length === 6);
    // 2파를 사흘짜리로 만든다: 1파 40일, 2파 3일
    const squeezed = [...path([100, 160], 40), ...path([160, 125], 3).slice(1), ...path([125, 230, 200, 260], 40).slice(1)].map((bar, i) => ({ ...bar, date: new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString() }));
    const short = analyzeElliott(squeezed).candidates.find((c) => c.kind === "impulse" && c.points.length === 6);
    expect(base).toBeDefined();
    if (short) {
      expect(short.rules.some((rule) => rule.id === "time2")).toBe(true);
      expect(short.confidence).toBeLessThan(base?.confidence ?? 0);
    }
  });

  it("does not show the same reading twice", () => {
    const result = analyzeElliott(path([100, 160, 125, 230, 200, 260, 215], 40));
    const keys = result.candidates.map((c) => `${c.kind}|${c.stage.split(" · ")[1]}|${c.points.slice(1).map((p) => p.index).join(",")}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("counts a down zigzag and drops one whose B wave passes the start of A", () => {
    // 상승 뒤 조정: A 200→150, B 61.8% 되돌림, C 진행
    const a = 150;
    const b = a + 50 * 0.618;
    const ok = analyzeElliott(path([120, 200, a, b, b - 50 * 0.9], 40), { multiplier: 3 });
    const zz = ok.candidates.find((c) => c.kind === "zigzag" && c.points.length === 4);
    expect(zz?.points.map((p) => p.label)).toEqual(["0", "A", "B", "C"]);
    expect(zz?.direction).toBe("down");
    expect(zz?.invalidation.price).toBeCloseTo(200 * 1.003, 0);
    const bad = analyzeElliott(path([120, 200, 150, 215, 160], 40), { multiplier: 3 });
    expect(bad.candidates.find((c) => c.kind === "zigzag" && c.points[1]?.price !== undefined && Math.round(c.points[0]?.price ?? 0) === Math.round(200 * 1.003))).toBeUndefined();
  });

  it("reports short history as unmeasured, not as zero candidates", () => {
    const result = analyzeElliott(path([100, 120], 30));
    expect(result.quality).toBe("UNMEASURED");
    expect(result.missing).toContain("BARS_TOO_SHORT");
    expect(result.candidates).toEqual([]);
  });
});

describe("elliott route", () => {
  it("asks for a symbol instead of failing", async () => {
    const response = await handleRequest(new Request("https://tis.test/api/elliott"), testEnv() as unknown as Env);
    const body = (await response.json()) as { missing: string[] };
    expect(body.missing).toContain("SYMBOL_REQUIRED");
  });

  it("serves cached bars with candidates and never places an order", async () => {
    const env = testEnv();
    const w1 = 60;
    const p2 = 160 - w1 * 0.618;
    const p3 = p2 + w1 * 1.618;
    const bars = path([100, 160, p2, p3, p3 - (p3 - p2) * 0.382, p3 + 10]);
    await env.TIS_CACHE.put("bars:v1:TEST:auto", JSON.stringify({ symbol: "TEST", bars, source: "test", asOf: bars.at(-1)?.date, splitAdjusted: false, quality: "MEASURED", missing: [] }));
    const response = await handleRequest(
      new Request("https://tis.test/api/elliott?symbol=test&days=900", { headers: { authorization: "Bearer read-key-test" } }),
      env as unknown as Env,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { orderPlaced: boolean; bars: unknown[]; analysis: { candidates: unknown[] }; source: string };
    expect(body.orderPlaced).toBe(false);
    expect(body.source).toBe("test");
    expect(body.bars.length).toBe(bars.length);
    expect(body.analysis.candidates.length).toBeGreaterThan(0);
  });

  it("serves the page without any order controls", async () => {
    const response = await handleRequest(new Request("https://tis.test/elliott"), testEnv() as unknown as Env);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("엘리엇 파동 후보");
    expect(html).not.toContain("/api/trade");
    expect(html).toContain("이 브라우저에 저장돼요");
    expect(html).toContain("키 지우기");
    expect(html).not.toContain("이 탭을 닫으면");
    expect(html).not.toContain("sessionStorage.setItem");
    expect(html).not.toContain("TIS_TRADE_KEY");
  });
});

const FIXTURE = "fixture-read-key";
const OLDER = "older-tab-key";

type MemoryStore = {
  data: Record<string, string>;
  getItem(name: string): string | null;
  setItem(name: string, value: string): void;
  removeItem(name: string): void;
};

type KeyEl = {
  hidden: boolean;
  value: string;
  textContent: string;
  className: string;
  focused: boolean;
  listeners: Record<string, (event: { preventDefault(): void }) => void>;
  focus(): void;
  addEventListener(type: string, fn: (event: { preventDefault(): void }) => void): void;
};

type ElliottHarness = {
  key(): string;
  migrateReadKey(): void;
  forgetKey(): void;
  fetchOne(symbol: string, refresh?: boolean): Promise<void>;
  localStorage: MemoryStore;
  sessionStorage: MemoryStore;
  elements: Record<string, KeyEl>;
  fetchCalls: Array<{ url: string; authorization: string }>;
  fetchResult: { status: number; body: string };
  state: { data: Record<string, { error?: { status?: number; code?: string } }> };
};

function memoryStore(initial: Record<string, string>, failSet = false): MemoryStore {
  const data = { ...initial };
  return {
    data,
    getItem(name) {
      return Object.prototype.hasOwnProperty.call(data, name) ? (data[name] ?? null) : null;
    },
    setItem(name, value) {
      if (failSet) throw new Error("storage blocked");
      data[name] = String(value);
    },
    removeItem(name) {
      delete data[name];
    },
  };
}

function sliceBetween(html: string, start: string, end: string): string {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`elliott script is missing ${start}`);
  return html.slice(from, to);
}

function bootElliottKey(localInit: Record<string, string> = {}, sessionInit: Record<string, string> = {}, failLocalSet = false): ElliottHarness {
  const localStorage = memoryStore(localInit, failLocalSet);
  const sessionStorage = memoryStore(sessionInit);
  const elements: Record<string, KeyEl> = {};
  const $ = (id: string): KeyEl => {
    const existing = elements[id];
    if (existing) return existing;
    const created: KeyEl = {
      hidden: id === "keyBox" || id === "keyClear",
      value: "",
      textContent: "",
      className: "",
      focused: false,
      listeners: {},
      focus() {
        this.focused = true;
      },
      addEventListener(type, fn) {
        this.listeners[type] = fn;
      },
    };
    elements[id] = created;
    return created;
  };
  const fetchCalls: Array<{ url: string; authorization: string }> = [];
  const fetchResult = { status: 200, body: "{}" };
  const body = [
    "function renderList(){}",
    "function renderView(){}",
    sliceBetween(ELLIOTT_HTML, 'var READ_KEY="tisReadKey";', "function esc("),
    'var st={sel:"BTC-USD",days:365,data:{},busy:{},watch:["BTC-USD"],filter:"all",cand:0,show:{}};',
    sliceBetween(ELLIOTT_HTML, "function api(sym,refresh)", "function change("),
    sliceBetween(ELLIOTT_HTML, "function fetchOne(s,refresh)", "function select("),
    sliceBetween(ELLIOTT_HTML, '$("keyForm").addEventListener("submit"', "function color("),
    "return {key:key,migrateReadKey:migrateReadKey,forgetKey:forgetKey,fetchOne:fetchOne,st:st};",
  ].join("\n");
  const factory = new Function(
    "localStorage",
    "sessionStorage",
    "$",
    "fetch",
    body,
  ) as (
    localStorage: MemoryStore,
    sessionStorage: MemoryStore,
    $: (id: string) => KeyEl,
    fetch: (url: string, init?: { headers?: { authorization?: string } }) => Promise<{ status: number; ok: boolean; text: () => Promise<string> }>,
  ) => Pick<ElliottHarness, "key" | "migrateReadKey" | "forgetKey" | "fetchOne"> & { st: ElliottHarness["state"] };
  const harness = factory(
    localStorage,
    sessionStorage,
    $,
    (url, init) => {
      fetchCalls.push({ url, authorization: init?.headers?.authorization ?? "" });
      return Promise.resolve({
        status: fetchResult.status,
        ok: fetchResult.status >= 200 && fetchResult.status < 300,
        text: () => Promise.resolve(fetchResult.body),
      });
    },
  );
  return { ...harness, state: harness.st, localStorage, sessionStorage, elements, fetchCalls, fetchResult };
}

describe("elliott read key", () => {
  it("shares the dashboard browser key and says so", () => {
    expect(ELLIOTT_HTML).toContain('var READ_KEY="tisReadKey"');
    expect(ELLIOTT_HTML).toContain("storageSet(localStorage,value)");
    expect(ELLIOTT_HTML).toContain("이 브라우저에 저장돼요");
    expect(ELLIOTT_HTML).toContain("키 지우기");
    expect(ELLIOTT_HTML).toContain("r.status===401");
    expect(ELLIOTT_HTML).toContain("e.status===429");
    expect(ELLIOTT_HTML).not.toContain("sessionStorage.setItem");
    expect(ELLIOTT_HTML).not.toContain("이 탭을 닫으면");
    expect(ELLIOTT_HTML).not.toContain("TIS_TRADE_KEY");
    const migrateAt = ELLIOTT_HTML.indexOf("migrateReadKey();");
    const startAt = ELLIOTT_HTML.indexOf("function start(");
    expect(migrateAt).toBeGreaterThan(0);
    expect(startAt).toBeGreaterThan(migrateAt);
  });

  it("moves a tab key once and keeps a key already stored for the dashboard", () => {
    const migrated = bootElliottKey({}, { tisReadKey: OLDER });
    expect(migrated.key()).toBe(OLDER);
    expect(migrated.localStorage.data.tisReadKey).toBe(OLDER);
    expect(migrated.sessionStorage.data.tisReadKey).toBeUndefined();
    expect(migrated.elements.keyForm?.hidden).toBe(true);
    expect(migrated.elements.keyClear?.hidden).toBe(false);

    const kept = bootElliottKey({ tisReadKey: FIXTURE }, { tisReadKey: OLDER });
    expect(kept.localStorage.data.tisReadKey).toBe(FIXTURE);
    expect(kept.sessionStorage.data.tisReadKey).toBeUndefined();
    expect(kept.key()).toBe(FIXTURE);
  });

  it("leaves the tab key in place when localStorage cannot store it", () => {
    const blocked = bootElliottKey({}, { tisReadKey: OLDER }, true);
    expect(blocked.key()).toBe("");
    expect(blocked.localStorage.data.tisReadKey).toBeUndefined();
    expect(blocked.sessionStorage.data.tisReadKey).toBe(OLDER);
  });

  it("saves a trimmed key and clears it without showing the value", () => {
    const harness = bootElliottKey();
    harness.elements.keyForm?.listeners.submit?.({ preventDefault() {} });
    harness.elements.key.value = "   ";
    harness.elements.keyForm?.listeners.submit?.({ preventDefault() {} });
    expect(harness.localStorage.data.tisReadKey).toBeUndefined();
    expect(harness.elements.keyMsg?.textContent).toContain("넣어 주세요");

    harness.elements.key.value = `  ${FIXTURE}  `;
    harness.fetchResult.status = 200;
    harness.fetchResult.body = JSON.stringify({ bars: [], analysis: { candidates: [] } });
    harness.elements.keyForm?.listeners.submit?.({ preventDefault() {} });
    expect(harness.localStorage.data.tisReadKey).toBe(FIXTURE);
    expect(harness.sessionStorage.data.tisReadKey).toBeUndefined();
    expect(harness.elements.key.value).toBe("");
    expect(harness.elements.keyForm?.hidden).toBe(true);
    expect(harness.elements.keyClear?.hidden).toBe(false);
    expect(harness.fetchCalls[0]?.url).toContain("refresh=1");
    expect(harness.fetchCalls[0]?.authorization).toBe(`Bearer ${FIXTURE}`);

    harness.elements.keyClear?.listeners.click?.({ preventDefault() {} });
    expect(harness.key()).toBe("");
    expect(harness.elements.keyForm?.hidden).toBe(false);
    expect(harness.elements.keyClear?.hidden).toBe(true);
    expect(harness.elements.key.focused).toBe(true);
    expect(harness.elements.keyMsg?.textContent).toContain("지웠습니다");
  });

  it("clears the shared key on 401 and keeps it on 429", async () => {
    const denied = bootElliottKey({ tisReadKey: FIXTURE });
    denied.fetchResult.status = 401;
    denied.fetchResult.body = JSON.stringify({ error: "AUTH_FAILED" });
    await denied.fetchOne("BTC-USD", true);
    expect(denied.key()).toBe("");
    expect(denied.localStorage.data.tisReadKey).toBeUndefined();
    expect(denied.elements.keyForm?.hidden).toBe(false);
    expect(denied.elements.keyClear?.hidden).toBe(true);
    expect(denied.elements.keyMsg?.textContent).toContain("다시 넣어 주세요");
    expect(denied.fetchCalls[0]?.authorization).toBe(`Bearer ${FIXTURE}`);

    const slow = bootElliottKey({ tisReadKey: FIXTURE });
    slow.fetchResult.status = 429;
    slow.fetchResult.body = JSON.stringify({ error: "SLOW" });
    await slow.fetchOne("BTC-USD", true);
    expect(slow.key()).toBe(FIXTURE);
    expect(slow.localStorage.data.tisReadKey).toBe(FIXTURE);
    expect(slow.elements.keyForm?.hidden).toBe(true);
    expect(slow.elements.keyClear?.hidden).toBe(false);
    expect(slow.state.data["BTC-USD"]?.error?.status).toBe(429);
  });
});
