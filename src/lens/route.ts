// AI 렌즈 읽기 API·기록 (2026-12-06, owner: claude). 공개 시세 분석이라 엘리엇과 같이 키 없이 본다(소유자 결정 2026-11-20 선례).
// 주문하지 않는다. 기록은 모의(paper) 판단만 KV에 남긴다.
import { chainJudges, geminiJudge, workersAiJudge, type AiDecision, type AiJudge } from "../analysis/lens/ai-judge.js";
import { compareRuleVsAi } from "../analysis/lens/ai-backtest.js";
import { backtestLens } from "../analysis/lens/backtest.js";
import { decideLens, type LensSignal } from "../analysis/lens/decide.js";
import { computeLens, DEFAULT_LENS_OPTIONS, LENS_SCHEMA, type LensBar } from "../analysis/lens/engine.js";
import { aggregateBars, loadCryptoBars, type CryptoInterval, type ExtraSource } from "../market/crypto-bars.js";
import { getYahooHourlyBars } from "../market/yahoo.js";

export const LENS_DEFAULT_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
export const LENS_SIGNALS_KEY = "lens:signals:v1";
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
export async function recordLensSignals(kv: Kv, deps: Deps = {}, symbols = LENS_DEFAULT_SYMBOLS): Promise<number> {
  const raw = await kv.get(LENS_SIGNALS_KEY).catch(() => null);
  let list: RecordedLensSignal[] = [];
  try { list = raw ? (JSON.parse(raw) as RecordedLensSignal[]) : []; } catch { list = []; }
  const seen = new Set(list.map((s) => `${s.symbol}|${s.timeframe}|${s.time}`));
  let added = 0;
  for (const symbol of symbols) {
    const loaded = await loadCryptoBars(symbol, "4h", SCAN_BARS, withYahoo(kv, deps));
    if (!loaded.bars.length) continue;
    const lens = computeLens(loaded.bars);
    // 마지막 3봉 안의 셋업만(크론이 한 번 빠져도 따라잡음)
    for (const b of lens.slice(-3)) {
      if (b.event !== "LONG_SETUP" && b.event !== "SHORT_SETUP") continue;
      const key = `${symbol}|4h|${b.time}`;
      if (seen.has(key)) continue;
      const d = decideLens(b);
      list.push({ symbol, timeframe: "4h", time: b.time, event: b.event, decision: d.decision, confidence: d.confidence, entry: d.entry, stop: d.stop, target1: d.target1, target2: d.target2, recordedAt: new Date(deps.now ?? Date.now()).toISOString(), mode: "paper" });
      seen.add(key);
      added += 1;
    }
  }
  if (added) await kv.put(LENS_SIGNALS_KEY, JSON.stringify(list.slice(-500)));
  return added;
}

// ---- 규칙 vs AI 판단 비교 (2026-12-06) ----

export type LensAiEnv = { AI?: { run(model: string, input: unknown): Promise<unknown> }; GEMINI_API_KEY?: string };

export function makeLensJudge(env: LensAiEnv, fetchImpl?: typeof fetch): AiJudge | null {
  const judges: AiJudge[] = [];
  if (env.GEMINI_API_KEY) judges.push(geminiJudge(env.GEMINI_API_KEY, fetchImpl));
  if (env.AI) judges.push(workersAiJudge(env.AI));
  return judges.length ? chainJudges(judges) : null;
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
  const judge = withAi ? (deps.judge !== undefined ? deps.judge : makeLensJudge(env, deps.fetchImpl)) : null;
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
