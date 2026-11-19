import type { Bar } from "../analysis/bars.js";
import type { RuntimeEnv } from "../env.js";
import { round, type Quality } from "../number.js";
import { logError } from "../log.js";
import {
  classifyCurve,
  classifyDrawdown,
  classifyHighYield,
  classifyLiquidityChange,
  classifyUsdKrwChange,
  classifyVix,
  overallRegime,
  regimeKo,
  type Regime,
} from "./regime.js";
import { drawdownFromBars, latestPair, netLiquidityMillions, parseFredCsv, parseFredObservations, shiftDate, valueOnOrBefore, type Observation } from "./series.js";

export const MACRO_CACHE_KEY = "macro:panel:v1";
export const ANALYSIS_CRON = "30 22 * * 1-5";

const FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";
const FRED_JSON = "https://api.stlouisfed.org/fred/series/observations";
const TIMEOUT_MS = 8_000;

export type MacroIndicator = {
  id: string;
  value: number | null;
  change: number | null;
  unit: string;
  date: string | null;
  source: string | null;
  regime: Regime;
  explanationKo: string;
  quality: Quality;
  missing: string[];
};

export type MacroPanel = {
  generatedAt: string;
  indicators: MacroIndicator[];
  overall: ReturnType<typeof overallRegime>;
  overallExplanationKo: string;
  feedsAutoTrading: false;
  orderPlaced: false;
};

type BarsLoader = (symbol: string) => Promise<Bar[]>;

export async function buildMacroPanel(env: RuntimeEnv, fetchImpl: typeof fetch, loadBars: BarsLoader): Promise<MacroPanel> {
  const [vixFred, curve, hy, walcl, reserves, rrp, tga, vixYahoo, spx, nasdaq, kospi, kosdaq, fx] = await Promise.all([
    loadFred(env, fetchImpl, "VIXCLS"),
    loadFred(env, fetchImpl, "T10Y2Y"),
    loadFred(env, fetchImpl, "BAMLH0A0HYM2"),
    loadFred(env, fetchImpl, "WALCL"),
    loadFred(env, fetchImpl, "WRESBAL"),
    loadFred(env, fetchImpl, "RRPONTSYD"),
    loadFred(env, fetchImpl, "WTREGEN"),
    loadBars("^VIX").catch(() => [] as Bar[]),
    loadBars("^GSPC").catch(() => [] as Bar[]),
    loadBars("^IXIC").catch(() => [] as Bar[]),
    loadBars("^KS11").catch(() => [] as Bar[]),
    loadBars("^KQ11").catch(() => [] as Bar[]),
    loadBars("KRW=X").catch(() => [] as Bar[]),
  ]);
  const vix = vixFred.latest ?? yahooLevel(vixYahoo);
  const vixSource = vixFred.latest ? vixFred.source : vixYahoo.length ? "yahoo:^VIX" : null;
  const liquidity = liquidityIndicator(walcl, tga, rrp);
  const indicators: MacroIndicator[] = [
    levelIndicator("vix", vix, vixSource, "index", classifyVix(vix?.value ?? null), explainVix),
    levelIndicator("us10y2y", curve.latest, curve.source, "percent", classifyCurve(curve.latest?.value ?? null), explainCurve),
    levelIndicator("hySpread", hy.latest, hy.source, "percent", classifyHighYield(hy.latest?.value ?? null), explainHy),
    levelIndicator("walcl", walcl.latest, walcl.source, "USD millions", "UNMEASURED", () => "연준 총자산(WALCL) 수준입니다. 방향 국면은 부여하지 않고 순유동성 계산에만 씁니다."),
    levelIndicator("reserves", reserves.latest, reserves.source, "USD millions", "UNMEASURED", () => "지급준비금(WRESBAL) 수준입니다. 방향 국면은 부여하지 않고 참고 항목입니다."),
    levelIndicator("rrp", rrp.latest, rrp.source, "USD billions", "UNMEASURED", () => "역레포(RRP) 수준입니다. 순유동성에서는 10억 달러를 100만 달러로 환산해 뺍니다."),
    levelIndicator("tga", tga.latest, tga.source, "USD millions", "UNMEASURED", () => "재무부 일반계정(TGA) 수준입니다. 늘어나면 순유동성에서 차감됩니다."),
    liquidity,
    priceIndicator("spxDrawdown", drawdownFromBars(spx), "S&P 500"),
    priceIndicator("nasdaqDrawdown", drawdownFromBars(nasdaq), "나스닥"),
    priceIndicator("kospiDrawdown", drawdownFromBars(kospi), "코스피"),
    priceIndicator("kosdaqDrawdown", drawdownFromBars(kosdaq), "코스닥"),
    fxIndicator(drawdownFromBars(fx)),
  ];
  const scored = [
    indicators.find((item) => item.id === "vix"),
    indicators.find((item) => item.id === "us10y2y"),
    indicators.find((item) => item.id === "hySpread"),
    indicators.find((item) => item.id === "netLiquidity"),
    indicators.find((item) => item.id === "spxDrawdown"),
    indicators.find((item) => item.id === "nasdaqDrawdown"),
    indicators.find((item) => item.id === "kospiDrawdown"),
    indicators.find((item) => item.id === "kosdaqDrawdown"),
    indicators.find((item) => item.id === "usdkrw"),
  ].map((item) => item?.regime ?? "UNMEASURED");
  const overall = overallRegime(scored);
  return {
    generatedAt: new Date().toISOString(),
    indicators,
    overall,
    overallExplanationKo: `측정된 ${overall.measured}개 지표 평균으로 종합 국면은 ${regimeKo(overall.label)}입니다.`,
    feedsAutoTrading: false,
    orderPlaced: false,
  };
}

export async function refreshMacroCache(env: RuntimeEnv, fetchImpl: typeof fetch = fetch, loadBars?: BarsLoader): Promise<MacroPanel> {
  const panel = await buildMacroPanel(env, fetchImpl, loadBars ?? ((symbol) => loadYahooBars(env, symbol, fetchImpl)));
  await env.TIS_CACHE.put(MACRO_CACHE_KEY, JSON.stringify(panel), { expirationTtl: 60 * 60 * 36 });
  return panel;
}

export async function readMacroCache(env: RuntimeEnv): Promise<MacroPanel | null> {
  const raw = await env.TIS_CACHE.get(MACRO_CACHE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MacroPanel;
  } catch {
    return null;
  }
}

function levelIndicator(
  id: string,
  latest: { value: number; change: number | null; date: string } | null,
  source: string | null,
  unit: string,
  regime: Regime,
  explain: (value: number | null, regime: Regime) => string,
): MacroIndicator {
  if (!latest) {
    return { id, value: null, change: null, unit, date: null, source, regime: "UNMEASURED", explanationKo: explain(null, "UNMEASURED"), quality: "UNMEASURED", missing: ["NO_OBSERVATION"] };
  }
  return {
    id,
    value: round(latest.value, 4),
    change: latest.change,
    unit,
    date: latest.date,
    source,
    regime,
    explanationKo: explain(latest.value, regime),
    quality: "MEASURED",
    missing: [],
  };
}

function liquidityIndicator(
  walcl: { observations: Observation[]; source: string | null },
  tga: { observations: Observation[]; source: string | null },
  rrp: { observations: Observation[]; source: string | null },
): MacroIndicator {
  const walclNow = latestPair(walcl.observations);
  const tgaNow = latestPair(tga.observations);
  const rrpNow = latestPair(rrp.observations);
  const missing: string[] = [];
  if (!walclNow) missing.push("WALCL");
  if (!tgaNow) missing.push("TGA");
  if (!rrpNow) missing.push("RRP");
  if (!walclNow || !tgaNow || !rrpNow) {
    return {
      id: "netLiquidity",
      value: null,
      change: null,
      unit: "USD millions",
      date: null,
      source: "fred",
      regime: "UNMEASURED",
      explanationKo: "순유동성(WALCL−TGA−RRP)을 계산할 구성 항목이 빠졌습니다. 빠진 값은 0으로 넣지 않습니다.",
      quality: "UNMEASURED",
      missing,
    };
  }
  const asOf = [walclNow.date, tgaNow.date, rrpNow.date].sort()[0] ?? walclNow.date;
  const now = netLiquidityMillions(walclNow.value, tgaNow.value, rrpNow.value);
  const thenDate = shiftDate(asOf, -28);
  const walclThen = valueOnOrBefore(walcl.observations, thenDate);
  const tgaThen = valueOnOrBefore(tga.observations, thenDate);
  const rrpThen = valueOnOrBefore(rrp.observations, thenDate);
  const then = walclThen === null || tgaThen === null || rrpThen === null ? null : netLiquidityMillions(walclThen, tgaThen, rrpThen);
  const changePct = then === null || then === 0 ? null : round(((now - then) / Math.abs(then)) * 100, 4);
  const regime = classifyLiquidityChange(changePct);
  return {
    id: "netLiquidity",
    value: round(now, 2),
    change: changePct,
    unit: "USD millions",
    date: asOf,
    source: [walcl.source, tga.source, rrp.source].filter(Boolean).join("+") || "fred",
    regime,
    explanationKo:
      changePct === null
        ? "순유동성 수준은 계산됐지만 4주 전 비교값이 없어 변화율은 미측정입니다."
        : `순유동성은 4주 전보다 ${changePct}%이며 ${regimeKo(regime)}으로 분류합니다.`,
    quality: changePct === null ? "PARTIAL" : "MEASURED",
    missing: changePct === null ? ["LIQUIDITY_CHANGE"] : [],
  };
}

function priceIndicator(id: string, stats: ReturnType<typeof drawdownFromBars>, name: string): MacroIndicator {
  const regime = classifyDrawdown(stats.drawdown52wPct);
  return {
    id,
    value: stats.drawdown52wPct,
    change: stats.changePct,
    unit: "percent from 52w high",
    date: stats.asOf,
    source: stats.historyBars ? "yahoo" : null,
    regime,
    explanationKo:
      stats.drawdown52wPct === null
        ? `${name} 52주 고점 대비 낙폭을 계산할 일봉이 부족합니다.`
        : `${name}는 52주 고점 대비 ${stats.drawdown52wPct}%이며 ${regimeKo(regime)}입니다. 조회 구간 고점 대비는 ${stats.drawdownHistoryPct}%입니다.`,
    quality: stats.drawdown52wPct === null ? "UNMEASURED" : "MEASURED",
    missing: stats.drawdown52wPct === null ? ["DRAWDOWN_52W"] : [],
  };
}

function fxIndicator(stats: ReturnType<typeof drawdownFromBars>): MacroIndicator {
  const regime = classifyUsdKrwChange(stats.change20dPct);
  return {
    id: "usdkrw",
    value: stats.last,
    change: stats.change20dPct,
    unit: "KRW per USD",
    date: stats.asOf,
    source: stats.last === null ? null : "yahoo:KRW=X",
    regime,
    explanationKo:
      stats.change20dPct === null
        ? "원/달러 20거래일 변화를 측정하지 못했습니다."
        : `원/달러는 20거래일 전보다 ${stats.change20dPct}%이며 ${regimeKo(regime)}입니다. 달러 강세는 위험회피로 분류합니다.`,
    quality: stats.change20dPct === null ? "UNMEASURED" : "MEASURED",
    missing: stats.last === null ? ["NO_FX"] : stats.change20dPct === null ? ["FX_CHANGE_20D"] : [],
  };
}

function explainVix(value: number | null, regime: Regime): string {
  if (value === null) return "VIX를 측정하지 못했습니다.";
  return `VIX ${value}은 ${regimeKo(regime)} 구간입니다. 16 미만은 위험선호, 25 초과는 위험회피입니다.`;
}

function explainCurve(value: number | null, regime: Regime): string {
  if (value === null) return "미국 10년-2년 금리차를 측정하지 못했습니다.";
  return `10년-2년 금리는 ${value}%p로 ${regimeKo(regime)}입니다. 0 미만은 역전(위험회피), 0.5%p 이상은 위험선호입니다.`;
}

function explainHy(value: number | null, regime: Regime): string {
  if (value === null) return "하이일드 신용 스프레드를 측정하지 못했습니다.";
  return `하이일드 스프레드는 ${value}%로 ${regimeKo(regime)}입니다. 3.5% 미만은 위험선호, 5.5% 초과는 위험회피입니다.`;
}

async function loadFred(env: RuntimeEnv, fetchImpl: typeof fetch, seriesId: string): Promise<{ observations: Observation[]; latest: ReturnType<typeof latestPair>; source: string | null }> {
  const key = env.FRED_API_KEY?.trim();
  if (key) {
    const fromJson = await fredJson(fetchImpl, seriesId, key);
    if (fromJson.length) return { observations: fromJson, latest: latestPair(fromJson), source: `fred-json:${seriesId}` };
  }
  const fromCsv = await fredCsv(fetchImpl, seriesId);
  return { observations: fromCsv, latest: latestPair(fromCsv), source: fromCsv.length ? `fred-csv:${seriesId}` : null };
}

async function fredCsv(fetchImpl: typeof fetch, seriesId: string): Promise<Observation[]> {
  try {
    const response = await fetchImpl(`${FRED_CSV}${seriesId}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return [];
    return parseFredCsv(await response.text());
  } catch (error) {
    logError({ message: "fred csv failed", seriesId, error: error instanceof Error ? error.message : "error" });
    return [];
  }
}

async function fredJson(fetchImpl: typeof fetch, seriesId: string, apiKey: string): Promise<Observation[]> {
  const url = new URL(FRED_JSON);
  url.searchParams.set("series_id", seriesId);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("sort_order", "asc");
  url.searchParams.set("limit", "400");
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return [];
    return parseFredObservations(await response.json());
  } catch (error) {
    logError({ message: "fred json failed", seriesId, error: error instanceof Error ? error.message.replaceAll(apiKey, "[redacted]") : "error" });
    return [];
  }
}

function yahooLevel(bars: readonly Bar[]): { value: number; change: number | null; date: string } | null {
  const stats = drawdownFromBars(bars);
  if (stats.last === null || !stats.asOf) return null;
  return { value: stats.last, change: stats.changePct, date: stats.asOf };
}

async function loadYahooBars(env: RuntimeEnv, symbol: string, fetchImpl: typeof fetch): Promise<Bar[]> {
  const { createYahooSource } = await import("../market/yahoo.js");
  const result = await createYahooSource(env.TIS_CACHE, fetchImpl).getDailyBars(symbol, 365 * 20);
  return result.bars;
}
