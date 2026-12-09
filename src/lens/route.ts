// AI 렌즈 읽기 API·기록 (2026-12-06, owner: claude). 공개 시세 분석이라 엘리엇과 같이 키 없이 본다(소유자 결정 2026-11-20 선례).
// 주문하지 않는다. 기록은 모의(paper) 판단만 KV에 남긴다.
import { chainJudges, geminiJudge, githubModelsJudge, groqJudge, openRouterJudge, workersAiJudge, type AiDecision, type AiJudge } from "../analysis/lens/ai-judge.js";
import { compareRuleVsAi } from "../analysis/lens/ai-backtest.js";
import { backtestLens } from "../analysis/lens/backtest.js";
import { decideLens, type LensSignal } from "../analysis/lens/decide.js";
import { computeLens, DEFAULT_LENS_OPTIONS, LENS_SCHEMA, type LensBar } from "../analysis/lens/engine.js";
import { aggregateBars, loadCryptoBars, type CryptoInterval, type ExtraSource } from "../market/crypto-bars.js";
import { getYahooHourlyBars } from "../market/yahoo.js";
import { lensTrades } from "../analysis/lens/backtest.js";
import type { Bar } from "../analysis/bars.js";
import { recordJournalEntries } from "../journal/store.js";

export const LENS_DEFAULT_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
export const LENS_SIGNALS_KEY = "lens:signals:v1";
/** 모의 기록은 원본 설정(상위 시간대 중립)으로 한다: 3개월 검증에서 tis 설정(약 0R)보다 나았다(2026-12-06 사장님 결정). */
export const LENS_LIVE_OPTIONS = { htf: "none" as const };
export const LENS_JOURNAL_SEEN_KEY = "lens:journal:seen:v1";
export const LENS_JOURNAL_START_KEY = "lens:journal:start:v1";
const LENS_JOURNAL_RISK_USD = 10; // 가상 계좌 1,000달러 × 1% = 1R
const SCAN_BARS = 800; // EMA200 + ATR 백분위 100 + 일봉 EMA50(약 300봉)을 채우고 남게
const SCAN_TTL = 300; // 5분
const BACKTEST_TTL = 3 * 3600;

type Kv = { get(key: string): Promise<string | null>; put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void> };
type Deps = { fetchImpl?: typeof fetch; now?: number; extra?: ExtraSource[] };

/** 마지막 대체 출처: 야후 1시간봉을 4시간·일봉으로 묶는다(야후 일봉은 이미 Cloudflare에서 쓰고 있음) */
function yahooExtra(kv: Kv, fetchImpl?: typeof fetch): ExtraSource {
  return {
    name: "yahoo-1h",
    load: async (symbol, interval, count) => {
      const hoursPer = interval === "1d" ? 24 : interval === "4h" ? 4 : 1;
      const days = Math.ceil((count * hoursPer) / 24) + 3;
      const r = await getYahooHourlyBars(kv as never, symbol, days, fetchImpl);
      if (r.error && !r.bars.length) throw new Error(r.error);
      return aggregateBars(r.bars, interval);
    },
  };
}
const withYahoo = (kv: Kv, deps: Deps): Deps => ({ ...deps, extra: deps.extra ?? [yahooExtra(kv, deps.fetchImpl)] });

const intervalOf = (v: string | null): CryptoInterval => (v === "1h" || v === "1d" ? v : "4h");

function parseSymbols(raw: string | null): string[] {
  const list = String(raw ?? "").toUpperCase().split(/[\s,]+/).filter((s) => /^[A-Z0-9]{2,12}USDT$/.test(s));
  return [...new Set(list.length ? list : LENS_DEFAULT_SYMBOLS)].slice(0, 6);
}

/** 원본 패킷(ai-agent-lens/v1)과 비슷한 모양의 한 봉 요약 */
export function packetOf(symbol: string, interval: CryptoInterval, bar: LensBar, decision: LensSignal) {
  return {
    schema: LENS_SCHEMA,
    symbol,
    timeframe: interval,
    time: bar.time,
    event: bar.event,
    close: bar.close,
    regime: bar.regime,
    htf_bias: bar.htfBias,
    scores: { long: bar.longScore, short: bar.shortScore, threshold: DEFAULT_LENS_OPTIONS.scoreThreshold, long_factors: bar.longFactors, short_factors: bar.shortFactors },
    context: { rsi: bar.rsi, adx: bar.adx, atr_pct: bar.atrPct, rel_volume: bar.relVol },
    structure: bar.structure,
    trade: bar.trade,
    decision,
  };
}

export async function lensScan(kv: Kv, url: URL, deps: Deps = {}) {
  const interval = intervalOf(url.searchParams.get("tf"));
  const symbols = parseSymbols(url.searchParams.get("symbols"));
  const items = [];
  for (const symbol of symbols) {
    const cacheKey = `lens:scan:v1:${symbol}:${interval}`;
    const cached = await kv.get(cacheKey).catch(() => null);
    if (cached) { try { items.push(JSON.parse(cached)); continue; } catch { /* 다시 계산 */ } }
    const loaded = await loadCryptoBars(symbol, interval, SCAN_BARS, withYahoo(kv, deps));
    if (!loaded.bars.length) { items.push({ symbol, timeframe: interval, quality: "UNMEASURED", missing: loaded.missing, packet: null, recentSetups: [] }); continue; }
    const lens = computeLens(loaded.bars);
    const last = lens[lens.length - 1]!;
    const recentSetups = lens
      .map((b) => ({ b, d: decideLens(b) }))
      .filter(({ b }) => b.event === "LONG_SETUP" || b.event === "SHORT_SETUP")
      .slice(-5)
      .map(({ b, d }) => ({ time: b.time, event: b.event, decision: d.decision, confidence: d.confidence, entry: d.entry, stop: d.stop, target1: d.target1, target2: d.target2, concerns: d.concerns }));
    const item = { symbol, timeframe: interval, source: loaded.source, quality: last.ready ? loaded.quality : "PARTIAL", missing: loaded.missing, bars: loaded.bars.length, packet: packetOf(symbol, interval, last, decideLens(last)), recentSetups };
    items.push(item);
    await kv.put(cacheKey, JSON.stringify(item), { expirationTtl: SCAN_TTL }).catch(() => undefined);
  }
  return { schema: LENS_SCHEMA, timeframe: interval, items, orderPlaced: false, note: "참고용 분석입니다. 매수·매도 결정과 주문은 사장님이 합니다." };
}

export async function lensBacktest(kv: Kv, url: URL, deps: Deps = {}) {
  const interval = intervalOf(url.searchParams.get("tf"));
  const symbol = parseSymbols(url.searchParams.get("symbol"))[0]!;
  const n = Number(url.searchParams.get("bars") ?? "3000");
  const count = Number.isFinite(n) ? Math.min(Math.max(Math.round(n), 400), 4000) : 3000;
  const cacheKey = `lens:bt:v1:${symbol}:${interval}:${count}`;
  const cached = await kv.get(cacheKey).catch(() => null);
  if (cached) { try { return JSON.parse(cached); } catch { /* 다시 계산 */ } }
  const loaded = await loadCryptoBars(symbol, interval, count, withYahoo(kv, deps));
  if (loaded.bars.length < 400) return { symbol, timeframe: interval, quality: "UNMEASURED", missing: loaded.missing.length ? loaded.missing : ["TOO_FEW_BARS"], backtest: null, orderPlaced: false };
  const result = { symbol, timeframe: interval, source: loaded.source, quality: loaded.quality, missing: loaded.missing, backtest: backtestLens(loaded.bars), orderPlaced: false };
  await kv.put(cacheKey, JSON.stringify(result), { expirationTtl: BACKTEST_TTL }).catch(() => undefined);
  return result;
}

export type RecordedLensSignal = { symbol: string; timeframe: CryptoInterval; time: string; event: string; decision: string; confidence: number; entry: number | null; stop: number | null; target1: number | null; target2: number | null; recordedAt: string; mode: "paper" };

export async function listLensSignals(kv: Kv, limit = 50): Promise<RecordedLensSignal[]> {
  const raw = await kv.get(LENS_SIGNALS_KEY).catch(() => null);
  let list: RecordedLensSignal[] = [];
  try { list = raw ? (JSON.parse(raw) as RecordedLensSignal[]) : []; } catch { list = []; }
  return list.slice(-Math.min(Math.max(limit, 1), 500)).reverse();
}

/** 4시간봉이 막 닫힌 크론 칸에서: 새 셋업 판단을 모의 기록으로 남긴다(중복은 symbol+봉시각으로 막음). */
type PreBars = Map<string, Bar[]>;
async function barsFor(kv: Kv, deps: Deps, symbol: string, pre?: PreBars): Promise<Bar[]> {
  const hit = pre?.get(symbol);
  if (hit) return hit;
  const loaded = await loadCryptoBars(symbol, "4h", SCAN_BARS, withYahoo(kv, deps));
  pre?.set(symbol, loaded.bars);
  return loaded.bars;
}

/** 4시간 크론: 종목마다 시세를 한 번만 받아 신호 기록과 매매일지 기록에 같이 쓴다(하위 요청 수 절약). */
export async function runLensCron(kv: Kv, deps: Deps = {}, symbols = LENS_DEFAULT_SYMBOLS) {
  const pre: PreBars = new Map();
  const signals = await recordLensSignals(kv, deps, symbols, pre);
  const journal = await recordLensJournal(kv, deps, symbols, pre);
  return { signals, journal };
}

export async function recordLensSignals(kv: Kv, deps: Deps = {}, symbols = LENS_DEFAULT_SYMBOLS, pre?: PreBars): Promise<number> {
  const raw = await kv.get(LENS_SIGNALS_KEY).catch(() => null);
  let list: RecordedLensSignal[] = [];
  try { list = raw ? (JSON.parse(raw) as RecordedLensSignal[]) : []; } catch { list = []; }
  const seen = new Set(list.map((s) => `${s.symbol}|${s.timeframe}|${s.time}`));
  let added = 0;
  for (const symbol of symbols) {
    const bars = await barsFor(kv, deps, symbol, pre);
    if (!bars.length) continue;
    const lens = computeLens(bars, LENS_LIVE_OPTIONS);
    // 마지막 3봉 안의 셋업만(크론이 한 번 빠져도 따라잡음)
    for (const b of lens.slice(-3)) {
      if (b.event !== "LONG_SETUP" && b.event !== "SHORT_SETUP") continue;
      const key = `${symbol}|4h|${b.time}`;
      if (seen.has(key)) continue;
      const d = decideLens(b, LENS_LIVE_OPTIONS);
      list.push({ symbol, timeframe: "4h", time: b.time, event: b.event, decision: d.decision, confidence: d.confidence, entry: d.entry, stop: d.stop, target1: d.target1, target2: d.target2, recordedAt: new Date(deps.now ?? Date.now()).toISOString(), mode: "paper" });
      seen.add(key);
      added += 1;
    }
  }
  if (added) await kv.put(LENS_SIGNALS_KEY, JSON.stringify(list.slice(-500)));
  return added;
}

// ---- 규칙 vs AI 판단 비교 (2026-12-06) ----

export type LensAiEnv = {
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GITHUB_MODELS_TOKEN?: string;
};

/** 무료 AI 5단계: Gemini → Groq → OpenRouter → GitHub Models → Workers AI (키가 있는 것만) */
/** 무료 AI 순환 카운터(쓸 때마다 1 증가). KV 없으면 0 → Gemini 부터 */
export const LENS_RR_KEY = "lens:free_ai_rr";
export async function nextLensRR(kv?: Kv | null): Promise<number> {
  if (!kv) return 0;
  try { const n = parseInt((await kv.get(LENS_RR_KEY)) || "0", 10) || 0; await kv.put(LENS_RR_KEY, String(n + 1)); return n; } catch { return 0; }
}
export function rotateJudges<T>(list: T[], n: number): T[] {
  if (!list.length) return [];
  const k = ((n % list.length) + list.length) % list.length;
  return list.slice(k).concat(list.slice(0, k));
}

// 2026-12-09 사장님: "첫 번째 Gemini 썼으면 다음엔 2번, 그다음 3번 — 한 번 쓸 때마다 순환". 시작 AI 가 실패하면 다음 AI(한 바퀴).
export function makeLensJudge(env: LensAiEnv, fetchImpl?: typeof fetch, kv?: Kv | null): AiJudge | null {
  const judges: AiJudge[] = [];
  if (env.GEMINI_API_KEY) judges.push(geminiJudge(env.GEMINI_API_KEY, fetchImpl));
  if (env.GROQ_API_KEY) judges.push(groqJudge(env.GROQ_API_KEY, fetchImpl));
  if (env.OPENROUTER_API_KEY) judges.push(openRouterJudge(env.OPENROUTER_API_KEY, fetchImpl));
  if (env.GITHUB_MODELS_TOKEN) judges.push(githubModelsJudge(env.GITHUB_MODELS_TOKEN, fetchImpl));
  if (env.AI) judges.push(workersAiJudge(env.AI));
  if (!judges.length) return null;
  return async (packet) => chainJudges(rotateJudges(judges, await nextLensRR(kv)))(packet);
}

/** mode=original: 원본 지표 설정(4시간 차트에 상위 시간대 중립) / mode=tis: 일봉 바이어스(기본) */
export async function lensCompare(kv: Kv, env: LensAiEnv, url: URL, withAi: boolean, deps: Deps & { judge?: AiJudge | null; aiBudgetPerDay?: number } = {}) {
  const interval = intervalOf(url.searchParams.get("tf"));
  const symbol = parseSymbols(url.searchParams.get("symbol"))[0]!;
  const mode = url.searchParams.get("mode") === "original" ? "original" : "tis";
  const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const window = { from: day(url.searchParams.get("from")), to: day(url.searchParams.get("to")) };
  const loaded = await loadCryptoBars(symbol, interval, 3000, withYahoo(kv, deps));
  if (loaded.bars.length < 400) return { symbol, timeframe: interval, mode, quality: "UNMEASURED", missing: loaded.missing.length ? loaded.missing : ["TOO_FEW_BARS"], compare: null, orderPlaced: false };
  const judge = withAi ? (deps.judge !== undefined ? deps.judge : makeLensJudge(env, deps.fetchImpl, kv)) : null;
  const cache = {
    get: async (k: string) => { const v = await kv.get(k).catch(() => null); try { return v ? (JSON.parse(v) as AiDecision) : null; } catch { return null; } },
    put: async (k: string, v: AiDecision) => { await kv.put(k, JSON.stringify(v), { expirationTtl: 60 * 60 * 24 * 60 }).catch(() => undefined); },
  };
  // 키 없이 열린 경로는 하루 공용 AI 한도 안에서만 새로 묻는다(저장된 답은 한도와 무관하게 다시 씀)
  let maxCalls = 40;
  const budgetKey = `lens:ai:budget:${new Date(deps.now ?? Date.now()).toISOString().slice(0, 10)}`;
  let used = 0;
  if (deps.aiBudgetPerDay !== undefined) {
    used = Number((await kv.get(budgetKey).catch(() => null)) ?? "0") || 0;
    maxCalls = Math.max(0, Math.min(40, deps.aiBudgetPerDay - used));
  }
  const compare = await compareRuleVsAi(symbol, interval, loaded.bars, judge, { options: mode === "original" ? { htf: "none" } : {}, window, cache, maxCalls, cacheTag: mode });
  if (deps.aiBudgetPerDay !== undefined && compare.aiAsked > 0) await kv.put(budgetKey, String(used + compare.aiAsked), { expirationTtl: 2 * 86400 }).catch(() => undefined);
  return { symbol, timeframe: interval, mode, source: loaded.source, quality: loaded.quality, missing: loaded.missing, aiAvailable: Boolean(judge), compare, orderPlaced: false };
}

// ---- 비교 결과 자동 계산·공개 보기 (2026-12-06) ----
// 읽기 키 없이 보려고: AI 호출은 크론에서만 하고(한 시간에 한 번, 오래된 프리셋만), 결과만 저장해 공개한다.
export const COMPARE_PRESETS = [
  { symbol: "BTCUSDT", mode: "original", from: "2026-11-01", to: "2026-11-17" },
  { symbol: "ETHUSDT", mode: "original", from: "2026-11-01", to: "2026-11-17" },
  { symbol: "SOLUSDT", mode: "original", from: "2026-11-01", to: "2026-11-17" },
] as const;
const presetKey = (p: (typeof COMPARE_PRESETS)[number]) => `lens:cmp:v1:${p.symbol}:${p.mode}:${p.from}:${p.to}`;
const COMPARE_MAX_AGE_MS = 6 * 3600 * 1000;

type StoredCompare = { at: string; result: Awaited<ReturnType<typeof lensCompare>> };

/** 오래됐거나 없는(또는 AI가 덜 답한) 프리셋을 계산해 저장한다(기간이 짧아 셋업이 적으므로 한 번에 전부). 계산한 프리셋 목록 */
export async function refreshComparePreset(kv: Kv, env: LensAiEnv, deps: Deps & { judge?: AiJudge | null } = {}): Promise<string[]> {
  const now = deps.now ?? Date.now();
  const done: string[] = [];
  for (const p of COMPARE_PRESETS) {
    const raw = await kv.get(presetKey(p)).catch(() => null);
    let stored: StoredCompare | null = null;
    try { stored = raw ? (JSON.parse(raw) as StoredCompare) : null; } catch { stored = null; }
    const c = stored?.result?.compare ?? null;
    const incomplete = !c || c.aiCapped || (stored!.result.aiAvailable && c.aiAnswered < c.setups);
    if (stored && now - Date.parse(stored.at) < COMPARE_MAX_AGE_MS && !incomplete) continue;
    const url = new URL(`https://tis.local/api/lens/compare?symbol=${p.symbol}&mode=${p.mode}&from=${p.from}&to=${p.to}`);
    const result = await lensCompare(kv, env, url, true, deps);
    await kv.put(presetKey(p), JSON.stringify({ at: new Date(now).toISOString(), result } satisfies StoredCompare));
    done.push(`${p.symbol}:${p.mode}`);
  }
  return done;
}

export async function latestCompares(kv: Kv) {
  const items = [];
  for (const p of COMPARE_PRESETS) {
    const raw = await kv.get(presetKey(p)).catch(() => null);
    let stored: StoredCompare | null = null;
    try { stored = raw ? (JSON.parse(raw) as StoredCompare) : null; } catch { stored = null; }
    items.push({ preset: p, at: stored?.at ?? null, result: stored?.result ?? null });
  }
  return { items, orderPlaced: false, note: "AI 판단은 서버 크론이 한 시간에 한 번 무료 AI로 계산해 저장한 결과입니다. 참고용이며 주문하지 않습니다." };
}

// ---- 매매일지 기록 (2026-12-06) ----
const EXIT_KO: Record<string, string> = { TARGET_2: "목표2 도달", STOP: "손절", STOP_AFTER_T1: "목표1 뒤 손절", BREAKEVEN_AFTER_T1: "본전 청산", REPLACED: "반대 신호로 정리" };

/**
 * 끝난 AI 렌즈 거래를 매매일지에 한 줄씩 넣는다(주문 없음).
 * 처음 돌 때 시각을 기준점으로 저장하고, 그 전에 시작한 거래는 "backtest"(과거검증), 뒤에 시작한 거래는 "paper"(모의)로 넣는다.
 * 1R = 10달러(가상 1,000달러의 1%). 청산가는 수수료(편도 0.05%)를 뺀 값으로 적어 손익이 순손익과 같게 한다.
 */
export async function recordLensJournal(kv: Kv, deps: Deps = {}, symbols = LENS_DEFAULT_SYMBOLS, pre?: PreBars): Promise<{ added: number; backtest: number; paper: number }> {
  const nowIso = new Date(deps.now ?? Date.now()).toISOString();
  let start = await kv.get(LENS_JOURNAL_START_KEY).catch(() => null);
  if (!start) {
    start = nowIso;
    await kv.put(LENS_JOURNAL_START_KEY, start);
  }
  const rawSeen = await kv.get(LENS_JOURNAL_SEEN_KEY).catch(() => null);
  let seenList: string[] = [];
  try { seenList = rawSeen ? (JSON.parse(rawSeen) as string[]) : []; } catch { seenList = []; }
  const seen = new Set(seenList);
  const rows: Parameters<typeof recordJournalEntries>[1] = [];
  let backtest = 0;
  let paper = 0;
  for (const symbol of symbols) {
    const bars = await barsFor(kv, deps, symbol, pre);
    if (bars.length < 400) continue;
    for (const t of lensTrades(bars, { options: LENS_LIVE_OPTIONS })) {
      if (t.exit === "OPEN" || t.closedAt === null || t.netR === null) continue;
      const key = `${symbol}|${t.openedAt}`;
      if (seen.has(key)) continue;
      const risk = Math.abs(t.entry - t.stop);
      if (!(risk > 0) || !(t.entry > 0)) continue;
      const dir = t.side === "LONG" ? 1 : -1;
      const mode = t.openedAt < start ? "backtest" : "paper";
      const qty = LENS_JOURNAL_RISK_USD / risk;
      const exitPrice = t.entry + dir * t.netR * risk;
      rows.push({
        ticker: symbol,
        side: t.side === "LONG" ? "buy" : "sell",
        quantity: Math.round(qty * 1e8) / 1e8,
        price: t.entry,
        time: t.openedAt,
        mode,
        status: "filled",
        signalId: null,
        whySummaryKo: `AI 렌즈 ${t.side === "LONG" ? "롱" : "숏"} · ${EXIT_KO[t.exit] ?? t.exit} · ${t.netR >= 0 ? "+" : ""}${t.netR}R(수수료 뺀 값) · 청산 ${t.closedAt}`,
        strategy: "ai-lens",
        orderId: null,
        fillPrice: t.entry,
        fillQuantity: Math.round(qty * 1e8) / 1e8,
        fillTime: t.openedAt,
        exitPrice: Math.round(exitPrice * 1e6) / 1e6,
      });
      seen.add(key);
      if (mode === "backtest") backtest += 1; else paper += 1;
    }
  }
  if (rows.length) {
    await recordJournalEntries({ TIS_CACHE: kv as never }, rows);
    await kv.put(LENS_JOURNAL_SEEN_KEY, JSON.stringify([...seen].slice(-2000)));
  }
  return { added: rows.length, backtest, paper };
}
