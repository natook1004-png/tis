// AI 렌즈 엔진 — TradingView 지표 "AI Agent Lens"(MIT, roan-maverick)의 계산을 서버에서 그대로 재현한다 (2026-12-06, owner: claude).
// TradingView 앱·PC 없이 공개 시세 캔들만으로 봉마다 LONG/SHORT 점수, 국면, 셋업, 진입·손절·익절, 추적 상태를 낸다.
// 확정봉만 쓴다(마지막 봉이 아직 진행 중이면 호출 쪽에서 빼고 넘긴다). 주문하지 않는다.
import type { Bar } from "../bars.js";
import { atr, dmi, ema, macdHist, percentRank, pivots, rsi, sma, type Num } from "./series.js";

export const LENS_SCHEMA = "ai-agent-lens/v1";

export type LensOptions = {
  scoreThreshold: number;
  blockHighVol: boolean;
  /** 상위 시간대 바이어스: "1D"(4시간봉을 UTC 하루로 묶음) 또는 "none"(중립 10점, 원본에서 차트=상위 시간대일 때와 같음) */
  htf: "1D" | "none";
  htfEmaLen: number;
  emaFast: number;
  emaMid: number;
  emaSlow: number;
  slopeLen: number;
  rsiLen: number;
  rsiOB: number;
  rsiOS: number;
  adxLen: number;
  adxTrend: number;
  volLen: number;
  atrLen: number;
  atrPctLen: number;
  highVolPct: number;
  swingLen: number;
  stopAtr: number;
  t1R: number;
  t2R: number;
};

/** 원본 지표 기본값(SPECIFICATION.md §2). 상위 시간대만 4시간봉 기준으로 하루(1D)를 쓴다. */
export const DEFAULT_LENS_OPTIONS: LensOptions = {
  scoreThreshold: 70,
  blockHighVol: true,
  htf: "1D",
  htfEmaLen: 50,
  emaFast: 20,
  emaMid: 50,
  emaSlow: 200,
  slopeLen: 5,
  rsiLen: 14,
  rsiOB: 75,
  rsiOS: 25,
  adxLen: 14,
  adxTrend: 20,
  volLen: 20,
  atrLen: 14,
  atrPctLen: 100,
  highVolPct: 90,
  swingLen: 5,
  stopAtr: 1.5,
  t1R: 1.5,
  t2R: 3,
};

export type Regime = "HIGH_VOLATILITY" | "TREND_UP" | "TREND_DOWN" | "RANGE";
export type HtfBias = "UP" | "DOWN" | "FLAT" | "N/A";
export type TradeStatus = "NONE" | "ACTIVE" | "TARGET_1_HIT" | "TARGET_2_HIT" | "STOPPED" | "STOPPED_AFTER_T1";
export type LensEvent = "LONG_SETUP" | "SHORT_SETUP" | "TRADE_UPDATE" | "BAR_CLOSE" | "WARMUP";

export type Factors = { trend: number; momentum: number; strength: number; volume: number; htf: number };

export type LensTrade = {
  side: "LONG" | "SHORT" | "NONE";
  status: TradeStatus;
  entry: number | null;
  stop: number | null;
  target1: number | null;
  target2: number | null;
  openedAt: string | null;
};

export type LensBar = {
  time: string;
  close: number;
  ready: boolean;
  regime: Regime | null;
  htfBias: HtfBias;
  longScore: number | null;
  shortScore: number | null;
  longFactors: Factors | null;
  shortFactors: Factors | null;
  rsi: number | null;
  adx: number | null;
  atr: number | null;
  atrPct: number | null;
  relVol: number | null;
  structure: { bias: "BULLISH" | "BEARISH" | "MIXED"; event: "BREAK_UP" | "BREAK_DOWN" | "NONE"; lastSwingHigh: number | null; lastSwingLow: number | null };
  event: LensEvent;
  trade: LensTrade;
};

const r2 = (v: number | null): number | null => (v === null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);

/** 4시간봉을 UTC 하루로 묶어, 각 봉 시점에서 "이미 끝난 전날"까지의 종가·EMA로 바이어스를 낸다(미래 정보 없음). */
function dailyBias(bars: readonly Bar[], emaLen: number): HtfBias[] {
  const days: { day: string; close: number }[] = [];
  const dayIndexOfBar: number[] = [];
  for (const b of bars) {
    const day = b.date.slice(0, 10);
    if (!days.length || days[days.length - 1]!.day !== day) days.push({ day, close: b.close });
    else days[days.length - 1]!.close = b.close;
    dayIndexOfBar.push(days.length - 1);
  }
  const dEma = ema(days.map((d) => d.close), emaLen);
  return bars.map((_, i) => {
    const prev = dayIndexOfBar[i]! - 1; // 전날(이미 확정된 하루)
    if (prev < 0) return "N/A";
    const c = days[prev]!.close;
    const e = dEma[prev];
    if (e === null || e === undefined) return "N/A";
    return c > e ? "UP" : c < e ? "DOWN" : "FLAT";
  });
}

export function computeLens(bars: readonly Bar[], options: Partial<LensOptions> = {}): LensBar[] {
  const o = { ...DEFAULT_LENS_OPTIONS, ...options };
  const open = bars.map((b) => (b.open ?? b.close));
  const high = bars.map((b) => b.high);
  const low = bars.map((b) => b.low);
  const close = bars.map((b) => b.close);
  const volume: Num[] = bars.map((b) => (Number.isFinite(b.volume) && b.volume > 0 ? b.volume : null));

  const emaF = ema(close, o.emaFast);
  const emaM = ema(close, o.emaMid);
  const emaS = ema(close, o.emaSlow);
  const rsiV = rsi(close, o.rsiLen);
  const hist = macdHist(close);
  const { plus, minus, adx } = dmi(high, low, close, o.adxLen);
  const atrV = atr(high, low, close, o.atrLen);
  const atrPct = percentRank(atrV, o.atrPctLen);
  const volAvg = sma(volume, o.volLen);
  const htf: HtfBias[] = o.htf === "1D" ? dailyBias(bars, o.htfEmaLen) : bars.map(() => "N/A");
  const ph = pivots(high, o.swingLen, "high");
  const pl = pivots(low, o.swingLen, "low");

  const out: LensBar[] = [];
  let swingH1: number | null = null, swingH2: number | null = null, swingL1: number | null = null, swingL2: number | null = null;
  let prevLong: number | null = null;
  let prevShort: number | null = null;
  const trade: LensTrade & { side: "LONG" | "SHORT" | "NONE"; bar: number } = { side: "NONE", status: "NONE", entry: null, stop: null, target1: null, target2: null, openedAt: null, bar: -1 };

  for (let i = 0; i < bars.length; i++) {
    const c = close[i]!;
    if (ph[i] !== null) { swingH2 = swingH1; swingH1 = ph[i]!; }
    if (pl[i] !== null) { swingL2 = swingL1; swingL1 = pl[i]!; }
    const structBias = swingH1 !== null && swingH2 !== null && swingL1 !== null && swingL2 !== null
      ? (swingH1 > swingH2 && swingL1 > swingL2 ? "BULLISH" : swingH1 < swingH2 && swingL1 < swingL2 ? "BEARISH" : "MIXED")
      : "MIXED";
    const prevC = i > 0 ? close[i - 1]! : null;
    const breakUp = swingH1 !== null && prevC !== null && c > swingH1 && prevC <= swingH1;
    const breakDown = swingL1 !== null && prevC !== null && c < swingL1 && prevC >= swingL1;

    const need = [emaF[i], emaM[i], emaS[i], rsiV[i], hist[i], i > 0 ? hist[i - 1] : null, plus[i], minus[i], adx[i], atrV[i], atrPct[i], i >= o.slopeLen ? emaS[i - o.slopeLen] : null];
    const ready = need.every((v) => v !== null && v !== undefined);

    const base = {
      time: bars[i]!.date,
      close: c,
      htfBias: htf[i]!,
      rsi: r2(rsiV[i] ?? null),
      adx: r2(adx[i] ?? null),
      atr: atrV[i] ?? null,
      atrPct: r2(atrPct[i] ?? null),
      relVol: volume[i] !== null && volAvg[i] !== null && volAvg[i]! > 0 ? r2(volume[i]! / volAvg[i]!) : null,
      structure: { bias: structBias as "BULLISH" | "BEARISH" | "MIXED", event: (breakUp ? "BREAK_UP" : breakDown ? "BREAK_DOWN" : "NONE") as "BREAK_UP" | "BREAK_DOWN" | "NONE", lastSwingHigh: swingH1, lastSwingLow: swingL1 },
    };

    if (!ready) {
      out.push({ ...base, ready: false, regime: null, longScore: null, shortScore: null, longFactors: null, shortFactors: null, event: "WARMUP", trade: { side: "NONE", status: "NONE", entry: null, stop: null, target1: null, target2: null, openedAt: null } });
      prevLong = null;
      prevShort = null;
      continue;
    }

    const eF = emaF[i]!, eM = emaM[i]!, eS = emaS[i]!, rs = rsiV[i]!, h = hist[i]!, hPrev = hist[i - 1]!;
    const dp = plus[i]!, dm = minus[i]!, ax = adx[i]!, at = atrV[i]!, ap = atrPct[i]!;
    const slopeRef = emaS[i - o.slopeLen]!;

    const trendUp = c > eS && eS > slopeRef && ax >= o.adxTrend;
    const trendDown = c < eS && eS < slopeRef && ax >= o.adxTrend;
    const regime: Regime = ap >= o.highVolPct ? "HIGH_VOLATILITY" : trendUp ? "TREND_UP" : trendDown ? "TREND_DOWN" : "RANGE";

    const op = open[i]!;
    const bull = c > op;
    const bear = c < op;
    const rv = base.relVol;
    const lVol = bull && rv !== null && rv >= 1.5 ? 20 : bull && rv !== null && rv >= 1.0 ? 12 : bull && rv !== null ? 6 : 0;
    const sVol = bear && rv !== null && rv >= 1.5 ? 20 : bear && rv !== null && rv >= 1.0 ? 12 : bear && rv !== null ? 6 : 0;
    const hb = htf[i]!;
    const neutral = hb === "FLAT" || hb === "N/A";

    const longFactors: Factors = {
      trend: (eF > eM ? 7 : 0) + (eM > eS ? 7 : 0) + (c > eF ? 6 : 0),
      momentum: (rs > 50 ? (rs >= o.rsiOB ? 4 : 10) : 0) + (h > 0 ? 5 : 0) + (h > hPrev ? 5 : 0),
      strength: (dp > dm ? 10 : 0) + (dp > dm && ax >= o.adxTrend ? 10 : 0),
      volume: lVol,
      htf: hb === "UP" ? 20 : neutral ? 10 : 0,
    };
    const shortFactors: Factors = {
      trend: (eF < eM ? 7 : 0) + (eM < eS ? 7 : 0) + (c < eF ? 6 : 0),
      momentum: (rs < 50 ? (rs <= o.rsiOS ? 4 : 10) : 0) + (h < 0 ? 5 : 0) + (h < hPrev ? 5 : 0),
      strength: (dm > dp ? 10 : 0) + (dm > dp && ax >= o.adxTrend ? 10 : 0),
      volume: sVol,
      htf: hb === "DOWN" ? 20 : neutral ? 10 : 0,
    };
    const sum = (f: Factors) => f.trend + f.momentum + f.strength + f.volume + f.htf;
    const longScore = sum(longFactors);
    const shortScore = sum(shortFactors);

    const blocked = o.blockHighVol && regime === "HIGH_VOLATILITY";
    const longCond = longScore >= o.scoreThreshold && prevLong !== null && prevLong < o.scoreThreshold && regime !== "TREND_DOWN" && !blocked;
    const shortCond = shortScore >= o.scoreThreshold && prevShort !== null && prevShort < o.scoreThreshold && regime !== "TREND_UP" && !blocked;
    const longSig = longCond && !shortCond;
    const shortSig = shortCond && !longCond;

    // 1) 열린 추적 갱신(손절 먼저 확인 — 보수적)
    const statusBefore = trade.status;
    if (trade.side !== "NONE" && i > trade.bar) {
      const hi = high[i]!, lo = low[i]!;
      if (trade.side === "LONG") {
        if (lo <= trade.stop!) { trade.status = trade.status === "TARGET_1_HIT" ? "STOPPED_AFTER_T1" : "STOPPED"; trade.side = "NONE"; }
        else if (hi >= trade.target2!) { trade.status = "TARGET_2_HIT"; trade.side = "NONE"; }
        else if (hi >= trade.target1! && trade.status === "ACTIVE") trade.status = "TARGET_1_HIT";
      } else {
        if (hi >= trade.stop!) { trade.status = trade.status === "TARGET_1_HIT" ? "STOPPED_AFTER_T1" : "STOPPED"; trade.side = "NONE"; }
        else if (lo <= trade.target2!) { trade.status = "TARGET_2_HIT"; trade.side = "NONE"; }
        else if (lo <= trade.target1! && trade.status === "ACTIVE") trade.status = "TARGET_1_HIT";
      }
    }
    // 2) 새 셋업(같은 방향 열린 추적이 있으면 무시, 반대면 교체)
    let opened: "LONG" | "SHORT" | null = null;
    if (longSig && trade.side !== "LONG") {
      opened = "LONG";
      const stop = c - o.stopAtr * at;
      const risk = c - stop;
      Object.assign(trade, { side: "LONG", status: "ACTIVE", entry: c, stop, target1: c + o.t1R * risk, target2: c + o.t2R * risk, openedAt: bars[i]!.date, bar: i });
    } else if (shortSig && trade.side !== "SHORT") {
      opened = "SHORT";
      const stop = c + o.stopAtr * at;
      const risk = stop - c;
      Object.assign(trade, { side: "SHORT", status: "ACTIVE", entry: c, stop, target1: c - o.t1R * risk, target2: c - o.t2R * risk, openedAt: bars[i]!.date, bar: i });
    }
    const update = !opened && trade.status !== statusBefore;
    const event: LensEvent = opened === "LONG" ? "LONG_SETUP" : opened === "SHORT" ? "SHORT_SETUP" : update ? "TRADE_UPDATE" : "BAR_CLOSE";

    out.push({
      ...base,
      ready: true,
      regime,
      longScore,
      shortScore,
      longFactors,
      shortFactors,
      event,
      trade: { side: trade.side, status: trade.status, entry: trade.entry, stop: trade.stop, target1: trade.target1, target2: trade.target2, openedAt: trade.openedAt },
    });
    prevLong = longScore;
    prevShort = shortScore;
  }
  return out;
}
