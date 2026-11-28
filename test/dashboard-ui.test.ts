import { describe, expect, it } from "vitest";
import { DASHBOARD_HTML, dashboardResponse } from "../src/dashboard.js";

describe("dashboard presentation", () => {
  it("renders an ERP shell without order controls", () => {
    expect(DASHBOARD_HTML).toContain("TIS 대시보드");
    expect(DASHBOARD_HTML).toContain('href="#status"');
    expect(DASHBOARD_HTML).toContain('href="#signals"');
    expect(DASHBOARD_HTML).toContain('href="#journal"');
    expect(DASHBOARD_HTML).toContain('href="#paper"');
    expect(DASHBOARD_HTML).toContain("모의투자 기록");
    expect(DASHBOARD_HTML).toContain("/api/paper/trades");
    expect(DASHBOARD_HTML).toContain("실거래 기록은 이 표에 넣지 않습니다");
    expect(DASHBOARD_HTML).toContain("position:sticky");
    expect(DASHBOARD_HTML).toContain("--sidebar");
    expect(DASHBOARD_HTML).toContain('data-theme');
    expect(DASHBOARD_HTML).toContain("tabbar");
    expect(DASHBOARD_HTML).toContain("미측정");
    expect(DASHBOARD_HTML).toContain('t="dark"');
    expect(DASHBOARD_HTML).toContain('id="pnlChart"');
    expect(DASHBOARD_HTML).toContain('id="allocChart"');
    expect(DASHBOARD_HTML).toContain("cards-only");
    expect(DASHBOARD_HTML).toContain("skel");
    expect(DASHBOARD_HTML).toContain("없는 값은 0으로 넣지 않습니다");
    expect(DASHBOARD_HTML).toContain("areachart-x");
    expect(DASHBOARD_HTML).toContain("hbar-k");
    expect(DASHBOARD_HTML).toContain('preserveAspectRatio="none"');
    expect(DASHBOARD_HTML).toContain("분석 실행");
    expect(DASHBOARD_HTML).toContain("신호 조회");
    expect(DASHBOARD_HTML).toContain("신호를 불러오는 중");
    expect(DASHBOARD_HTML).toContain("분석을 실행하는 중");
    expect(DASHBOARD_HTML).toContain("주문은 넣지 않습니다");
    expect(DASHBOARD_HTML).toContain("/api/analysis/run");
    expect(DASHBOARD_HTML).toContain("tisReadKey");
    expect(DASHBOARD_HTML).toContain(" KST");
    expect(DASHBOARD_HTML).not.toContain("TIS_TRADE_KEY");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/orders");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/resume");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/");
    const response = dashboardResponse();
    expect(response.headers.get("content-security-policy")).toContain("connect-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("form-action 'none'");
    const scripts = [...DASHBOARD_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    const app = scripts.at(-1)?.[1] ?? "";
    expect(app).toContain("function renderPaper");
    new Function(app);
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
  innerHTML: string;
  textContent: string;
  focused: boolean;
  focus(): void;
};

type KeyHarness = {
  key(): string;
  migrateReadKey(): void;
  forgetKey(): void;
  api(path: string, body?: unknown): Promise<unknown>;
  save(): void;
  clear(): void;
  localStorage: MemoryStore;
  sessionStorage: MemoryStore;
  location: { hash: string };
  elements: Record<string, KeyEl>;
  $(id: string): KeyEl;
  loadLiveCalls: { n: number };
  fetchCalls: Array<{ url: string; authorization: string }>;
  fetchResult: { status: number; body: unknown; jsonOk: boolean };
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
  if (from < 0 || to < 0) throw new Error(`dashboard script is missing ${start}`);
  return html.slice(from, to);
}

function bootKeyHarness(localInit: Record<string, string> = {}, sessionInit: Record<string, string> = {}, failLocalSet = false): KeyHarness {
  const localStorage = memoryStore(localInit, failLocalSet);
  const sessionStorage = memoryStore(sessionInit);
  const elements: Record<string, KeyEl> = {};
  const $ = (id: string): KeyEl => {
    const existing = elements[id];
    if (existing) return existing;
    const created: KeyEl = {
      hidden: id === "keyClear",
      value: "",
      innerHTML: "",
      textContent: "",
      focused: false,
      focus() {
        this.focused = true;
      },
    };
    elements[id] = created;
    return created;
  };
  const location = { hash: "#status" };
  const loadLiveCalls = { n: 0 };
  const fetchCalls: Array<{ url: string; authorization: string }> = [];
  const fetchResult = { status: 200, body: {} as unknown, jsonOk: true };
  const body = [
    sliceBetween(DASHBOARD_HTML, 'var READ_KEY="tisReadKey";', "function kpi("),
    sliceBetween(DASHBOARD_HTML, "function explain(", "function syms("),
    sliceBetween(DASHBOARD_HTML, '$("keySave").onclick=', '$("evalBtn").onclick='),
    "return {key:key,migrateReadKey:migrateReadKey,forgetKey:forgetKey,api:api,save:$('keySave').onclick,clear:$('keyClear').onclick};",
  ].join("\n");
  const factory = new Function(
    "localStorage",
    "sessionStorage",
    "location",
    "$",
    "esc",
    "loadLive",
    "fetch",
    body,
  ) as (
    localStorage: MemoryStore,
    sessionStorage: MemoryStore,
    location: { hash: string },
    $: (id: string) => KeyEl,
    esc: (value: unknown) => string,
    loadLive: () => void,
    fetch: (url: string, init?: { headers?: { authorization?: string } }) => Promise<{ status: number; ok: boolean; json: () => Promise<unknown> }>,
  ) => Pick<KeyHarness, "key" | "migrateReadKey" | "forgetKey" | "api" | "save" | "clear">;
  const harness = factory(
    localStorage,
    sessionStorage,
    location,
    $,
    (value) => String(value ?? ""),
    () => {
      loadLiveCalls.n += 1;
    },
    (url, init) => {
      fetchCalls.push({ url, authorization: init?.headers?.authorization ?? "" });
      return Promise.resolve({
        status: fetchResult.status,
        ok: fetchResult.status >= 200 && fetchResult.status < 300,
        json() {
          if (!fetchResult.jsonOk) return Promise.reject(new SyntaxError("not json"));
          return Promise.resolve(fetchResult.body);
        },
      });
    },
  );
  return { ...harness, localStorage, sessionStorage, location, elements, $, loadLiveCalls, fetchCalls, fetchResult };
}

async function flush(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

describe("dashboard read key", () => {
  it("tells the owner the key stays in this browser and keeps a clear control", () => {
    expect(DASHBOARD_HTML).toContain("이 브라우저에 저장돼요");
    expect(DASHBOARD_HTML).toContain("키 지우기");
    expect(DASHBOARD_HTML).toContain('id="keyClear"');
    expect(DASHBOARD_HTML).toContain("storageSet(localStorage,value)");
    expect(DASHBOARD_HTML).toContain("store.setItem(READ_KEY,value)");
    expect(DASHBOARD_HTML).not.toContain("이 탭을 닫으면");
    expect(DASHBOARD_HTML).not.toContain("이 탭에");
    expect(DASHBOARD_HTML).not.toContain("sessionStorage.setItem");
    expect(DASHBOARD_HTML).not.toContain("TIS_TRADE_KEY");
    expect(DASHBOARD_HTML).toContain("r.status===401");
    const migrateAt = DASHBOARD_HTML.indexOf("migrateReadKey();");
    const loadAt = DASHBOARD_HTML.indexOf("else if(key())loadLive();");
    expect(migrateAt).toBeGreaterThan(0);
    expect(loadAt).toBeGreaterThan(migrateAt);
  });

  it("moves a tab key into localStorage once and does not overwrite a saved key", () => {
    const migrated = bootKeyHarness({}, { tisReadKey: OLDER });
    migrated.migrateReadKey();
    expect(migrated.key()).toBe(OLDER);
    expect(migrated.localStorage.data.tisReadKey).toBe(OLDER);
    expect(migrated.sessionStorage.data.tisReadKey).toBeUndefined();
    migrated.migrateReadKey();
    expect(migrated.localStorage.data.tisReadKey).toBe(OLDER);

    const kept = bootKeyHarness({ tisReadKey: FIXTURE }, { tisReadKey: OLDER });
    kept.migrateReadKey();
    expect(kept.localStorage.data.tisReadKey).toBe(FIXTURE);
    expect(kept.sessionStorage.data.tisReadKey).toBeUndefined();
    expect(kept.key()).toBe(FIXTURE);
  });

  it("leaves the tab key in place when localStorage cannot store it", () => {
    const blocked = bootKeyHarness({}, { tisReadKey: OLDER }, true);
    blocked.migrateReadKey();
    expect(blocked.key()).toBe("");
    expect(blocked.localStorage.data.tisReadKey).toBeUndefined();
    expect(blocked.sessionStorage.data.tisReadKey).toBe(OLDER);
  });

  it("saves a trimmed key, hides the prompt, and clears it from this browser", async () => {
    const harness = bootKeyHarness({}, { tisReadKey: OLDER });
    harness.$("key").value = "   ";
    harness.save();
    expect(harness.localStorage.data.tisReadKey).toBeUndefined();
    expect(harness.elements.keyMsg?.textContent).toContain("넣어 주세요");

    harness.$("key").value = `  ${FIXTURE}  `;
    harness.save();
    await flush();
    expect(harness.localStorage.data.tisReadKey).toBe(FIXTURE);
    expect(harness.sessionStorage.data.tisReadKey).toBeUndefined();
    expect(harness.$("key").value).toBe("");
    expect(harness.elements.keyEntry.hidden).toBe(true);
    expect(harness.elements.keyClear.hidden).toBe(false);
    expect(harness.loadLiveCalls.n).toBe(1);
    expect(harness.fetchCalls[0]?.url).toBe("/api/tis5/rules");
    expect(harness.fetchCalls[0]?.authorization).toBe(`Bearer ${FIXTURE}`);
    expect(harness.elements.keyMsg.innerHTML).toContain("이 브라우저에 읽기 키가 있습니다");

    harness.clear();
    expect(harness.key()).toBe("");
    expect(harness.localStorage.data.tisReadKey).toBeUndefined();
    expect(harness.elements.keyEntry.hidden).toBe(false);
    expect(harness.elements.keyClear.hidden).toBe(true);
    expect(harness.elements.key.focused).toBe(true);
    expect(harness.elements.keyMsg.textContent).toContain("지웠습니다");
  });

  it("drops a saved key and shows the prompt again when the server returns 401", async () => {
    const harness = bootKeyHarness({ tisReadKey: FIXTURE }, { tisReadKey: OLDER });
    harness.fetchResult.status = 401;
    harness.fetchResult.body = { error: "AUTH_FAILED" };
    await expect(harness.api("/api/analysis/run", {})).rejects.toThrow("읽기 키가 맞지 않습니다");
    expect(harness.key()).toBe("");
    expect(harness.localStorage.data.tisReadKey).toBeUndefined();
    expect(harness.sessionStorage.data.tisReadKey).toBeUndefined();
    expect(harness.elements.keyEntry.hidden).toBe(false);
    expect(harness.elements.keyClear.hidden).toBe(true);
    expect(harness.location.hash).toBe("#tools");
    expect(harness.elements.keyMsg.innerHTML).toContain("다시 넣어 주세요");
    expect(harness.fetchCalls[0]?.authorization).toBe(`Bearer ${FIXTURE}`);

    const again = bootKeyHarness({ tisReadKey: FIXTURE });
    again.fetchResult.status = 401;
    again.fetchResult.jsonOk = false;
    await expect(again.api("/api/signals/recent")).rejects.toThrow("읽기 키가 맞지 않습니다");
    expect(again.key()).toBe("");
    expect(again.elements.keyEntry.hidden).toBe(false);

    const cooldown = bootKeyHarness({ tisReadKey: FIXTURE });
    cooldown.fetchResult.status = 429;
    cooldown.fetchResult.body = { error: "ANALYSIS_COOLDOWN", messageKo: "잠시 뒤에 다시 실행할 수 있습니다." };
    await expect(cooldown.api("/api/analysis/run", {})).rejects.toThrow("잠시 뒤에 다시 실행할 수 있습니다.");
    expect(cooldown.key()).toBe(FIXTURE);
    expect(cooldown.location.hash).toBe("#status");
  });
});
