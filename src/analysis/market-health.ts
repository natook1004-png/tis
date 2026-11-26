// P1-1 장 상태(KST)·일봉 자료 점검, P1-2 하루 요약, P2 실적·공시 일정 경고
// (Gemini 묶음 tis_p1_p2_analysis.mjs 이관, 2026-11-26). 계산만 한다. 주문 경로 없음.
import type { Bar } from "./bars.js";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function toKstParts(isoOrMs: string | number) {
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(String(isoOrMs));
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + KST_OFFSET_MS);
  return {
    dateStr: d.toISOString().slice(0, 10),
    hhmm: d.getUTCHours() * 100 + d.getUTCMinutes(),
    weekday: d.getUTCDay(),
  };
}

export type HealthBar = Pick<Bar, "date" | "high" | "low" | "close" | "volume"> & { open?: number | null };

export function inspectMarketHealth(input: { nowIso: string; krxHolidays?: readonly string[]; mexcMaintenance?: boolean; bars?: readonly HealthBar[] }) {
  const kst = toKstParts(input.nowIso);
  if (!kst) return { ok: false as const, error: "INVALID_TIMESTAMP", orderPlaced: false as const, noTrade: true as const };
  const isWeekend = kst.weekday === 0 || kst.weekday === 6;
  const isHoliday = (input.krxHolidays ?? []).includes(kst.dateStr);
  // 정규장 09:00~15:30(KST). 15:30 체결까지 포함.
  const krxOpen = !isWeekend && !isHoliday && kst.hhmm >= 900 && kst.hhmm <= 1530;

  let nanCount = 0;
  let invalidOrderCount = 0;
  let prevTs: number | null = null;
  for (const bar of input.bars ?? []) {
    // 시가는 원천에서 비어 올 수 있어(null 허용) 고가·저가·종가·거래량만 본다
    const vals = [bar?.high, bar?.low, bar?.close, bar?.volume];
    const openBad = bar?.open !== null && bar?.open !== undefined && !Number.isFinite(bar.open);
    if (openBad || vals.some((v) => typeof v !== "number" || !Number.isFinite(v))) nanCount += 1;
    const ts = Date.parse(String(bar?.date ?? ""));
    if (!Number.isFinite(ts) || (prevTs !== null && ts <= prevTs)) invalidOrderCount += 1;
    if (Number.isFinite(ts)) prevTs = ts;
  }
  const warnings: string[] = [];
  if (nanCount > 0) warnings.push(`OHLCV_NAN_BARS:${nanCount}`);
  if (invalidOrderCount > 0) warnings.push(`BAR_ORDER_OR_TS_INVALID:${invalidOrderCount}`);
  if (input.mexcMaintenance) warnings.push("MEXC_MAINTENANCE_ACTIVE");
  return {
    ok: true as const,
    orderPlaced: false as const,
    noTrade: true as const,
    kstDate: kst.dateStr,
    krxMarketStatus: krxOpen ? ("OPEN" as const) : ("CLOSED" as const),
    mexcStatus: input.mexcMaintenance ? ("MAINTENANCE" as const) : ("OPEN_24_7" as const),
    barCount: (input.bars ?? []).length,
    dataHealthy: nanCount === 0 && invalidOrderCount === 0,
    nanCount,
    invalidOrderCount,
    warnings,
  };
}

export function buildDailySummaryReport(input: {
  kstDate: string | null;
  krxMarketStatus?: string | null;
  topCandidates?: readonly { symbol: string; fScore: number; compositeScore: number }[];
  paperSummary?: { tradeCount: number; winRatePct: number | null; totalPnl: number; maxDrawdown: number } | null;
  warnings?: readonly string[];
}) {
  const warnings = input.warnings ?? [];
  const picks = (input.topCandidates ?? []).slice(0, 5);
  const lines = [
    `[TIS 일일 요약] ${input.kstDate || "UNKNOWN_DATE"} (KRX: ${input.krxMarketStatus || "UNKNOWN"})`,
    "- 실주문 여부: 없음 (orderPlaced: false)",
    `- 헬스 경고: ${warnings.length > 0 ? warnings.join(", ") : "없음"}`,
  ];
  if (input.paperSummary && typeof input.paperSummary.tradeCount === "number") {
    const p = input.paperSummary;
    lines.push(`- 모의투자: ${p.tradeCount}건 | 승률 ${p.winRatePct ?? "-"}% | 손익 ${p.totalPnl} | MDD ${p.maxDrawdown}`);
  }
  lines.push(picks.length > 0
    ? `- 스크리너 상위: ${picks.map((p) => `${p.symbol}(F${p.fScore}/점수${p.compositeScore})`).join(", ")}`
    : "- 스크리너 상위: 조건 충족 종목 없음");
  return {
    orderPlaced: false as const,
    noTrade: true as const,
    kstDate: input.kstDate || null,
    subject: `[TIS 일일 요약] ${input.kstDate || ""} · 경고 ${warnings.length}건`,
    markdown: lines.join("\n"),
  };
}

/** 실적·공시 일정이 지금 기준 앞뒤 windowDays 안에 있으면 경고(지난 일정도 직후 변동성 때문에 포함). */
export function evaluateEventRisk(input: { symbol?: string | null; nowIso: string; events?: readonly { symbol?: string; type?: string; title?: string; dateIso?: string }[]; windowDays?: number }) {
  const nowMs = Date.parse(String(input.nowIso));
  if (!Number.isFinite(nowMs)) return { ok: false as const, error: "INVALID_TIMESTAMP", orderPlaced: false as const, noTrade: true as const };
  const windowDays = Number(input.windowDays ?? 2);
  const maxDiffMs = Math.max(0, Number.isFinite(windowDays) ? windowDays : 2) * DAY_MS;
  const symbol = input.symbol ? String(input.symbol).toUpperCase() : null;
  const matched: { type: string; title: string; dateIso: string; daysAway: number }[] = [];
  for (const ev of input.events ?? []) {
    if (symbol && ev?.symbol && ev.symbol.toUpperCase() !== symbol) continue;
    const evMs = Date.parse(String(ev?.dateIso ?? ""));
    if (!Number.isFinite(evMs)) continue;
    if (Math.abs(evMs - nowMs) <= maxDiffMs) {
      matched.push({ type: String(ev.type || "DISCLOSURE"), title: String(ev.title || ""), dateIso: String(ev.dateIso), daysAway: Math.round(((evMs - nowMs) / DAY_MS) * 10) / 10 });
    }
  }
  matched.sort((a, b) => a.daysAway - b.daysAway);
  return {
    ok: true as const,
    orderPlaced: false as const,
    noTrade: true as const,
    symbol,
    cautionLevel: matched.length > 0 ? ("HIGH" as const) : ("NORMAL" as const),
    badge: matched.length > 0 ? ("EVENT_VOLATILITY_WARNING" as const) : ("CLEAR" as const),
    matchedEvents: matched,
  };
}
