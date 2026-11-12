import { clamp, finiteNumber, mean, round, type Quality } from "../number.js";
import type { Bar } from "./bars.js";

export function indicatorsFromBars(bars: readonly Bar[]) {
  const last = bars.at(-1);
  const ret = (days: number): number | null => {
    const previous = bars.at(-1 - days);
    if (!last || !previous || previous.close <= 0) return null;
    return (last.close / previous.close - 1) * 100;
  };
  const ma20 = bars.length >= 20 ? mean(bars.slice(-20).map((bar) => bar.close)) : null;
  const priorVolume = bars.length >= 21 ? mean(bars.slice(-21, -1).map((bar) => bar.volume)) : null;
  let rsi14: number | null = null;
  if (bars.length >= 15) {
    let gain = 0;
    let loss = 0;
    for (let index = bars.length - 14; index < bars.length; index += 1) {
      const current = bars[index];
      const previous = bars[index - 1];
      if (!current || !previous) continue;
      const delta = current.close - previous.close;
      if (delta >= 0) gain += delta;
      else loss -= delta;
    }
    const lossAvg = loss / 14;
    rsi14 = lossAvg === 0 ? 100 : 100 - 100 / (1 + gain / 14 / lossAvg);
  }
  const previous = bars.at(-2);
  return {
    ret1: ret(1) === null ? null : round(ret(1) ?? 0, 2),
    ret5: ret(5) === null ? null : round(ret(5) ?? 0, 2),
    ret20: ret(20) === null ? null : round(ret(20) ?? 0, 2),
    volumeRatio: !last || !priorVolume || priorVolume <= 0 ? null : round(last.volume / priorVolume, 2),
    rsi14: rsi14 === null ? null : round(rsi14, 2),
    ma20GapPct: !last || !ma20 || ma20 <= 0 ? null : round((last.close / ma20 - 1) * 100, 2),
    prevVolumeRatio: !last || !previous || previous.volume <= 0 ? null : round(last.volume / previous.volume, 2),
    ma5: bars.length >= 5 ? mean(bars.slice(-5).map((bar) => bar.close)) : null,
    ma20,
    ma60: bars.length >= 60 ? mean(bars.slice(-60).map((bar) => bar.close)) : null,
    barCount: bars.length,
    asOf: last?.date ?? null,
  };
}

const unitMove = (pct: number, full: number) => clamp(50 + (pct / full) * 50, 0, 100);

export function scoreSurge(input: {
  ret1: number | null;
  ret5: number | null;
  ret20: number | null;
  volumeRatio: number | null;
  rsi14: number | null;
  ma20GapPct: number | null;
  issueScore: number | null;
}) {
  const ret1 = finiteNumber(input.ret1);
  const ret5 = finiteNumber(input.ret5);
  const ret20 = finiteNumber(input.ret20);
  const volumeRatio = finiteNumber(input.volumeRatio);
  const rsi14 = finiteNumber(input.rsi14);
  const gap = finiteNumber(input.ma20GapPct);
  const issue = finiteNumber(input.issueScore);
  const missing: string[] = [];
  if (ret1 === null) missing.push("1일 등락");
  if (ret5 === null) missing.push("5일 등락");
  if (ret20 === null) missing.push("20일 등락");
  if (volumeRatio === null || volumeRatio < 0) missing.push("거래량 배율");
  if (rsi14 === null || rsi14 < 0 || rsi14 > 100) missing.push("RSI");
  if (gap === null) missing.push("20일선 이격");
  if (issue === null || issue < 0 || issue > 100) missing.push("이슈점수");
  const price = ret1 === null || ret5 === null || ret20 === null ? null : round(0.5 * unitMove(ret1, 10) + 0.3 * unitMove(ret5, 15) + 0.2 * unitMove(ret20, 25), 2);
  const volume = volumeRatio === null || volumeRatio < 0 ? null : round(clamp((volumeRatio / 2) * 100, 0, 100), 2);
  const indicator = rsi14 === null || rsi14 < 0 || rsi14 > 100 || gap === null ? null : round(0.6 * rsi14 + 0.4 * unitMove(gap, 8), 2);
  const issueScore = issue === null || issue < 0 || issue > 100 ? null : round(issue, 2);
  const ready = price !== null && volume !== null && indicator !== null && issueScore !== null;
  const score = ready ? round(0.35 * (price ?? 0) + 0.3 * (volume ?? 0) + 0.2 * (indicator ?? 0) + 0.15 * (issueScore ?? 0), 2) : null;
  return {
    price,
    volume,
    indicator,
    issue: issueScore,
    score,
    quality: (ready ? "MEASURED" : missing.length >= 7 ? "UNMEASURED" : "PARTIAL") as Quality,
    missing,
    status: !ready ? "WAIT_NO_SIGNAL" : (score ?? 0) >= 80 && (volume ?? 0) >= 70 ? "SURGE_CANDIDATE" : (score ?? 0) >= 65 ? "SURGE_WATCH" : "WAIT_NO_SIGNAL",
  };
}

export function screenConditions(input: ReturnType<typeof indicatorsFromBars>) {
  const stack = input.ma5 === null || input.ma20 === null || input.ma60 === null ? null : input.ma5 > input.ma20 && input.ma20 > input.ma60;
  const pass = (value: number | null, ok: boolean) => (value === null ? null : ok);
  const checks = [
    { id: "ret1", label: "전일 대비", rule: "1일 등락 5% 이상", pass: pass(input.ret1, input.ret1 !== null && input.ret1 >= 5) },
    { id: "vol20", label: "20일 거래량", rule: "직전 20일 평균의 2배 이상", pass: pass(input.volumeRatio, input.volumeRatio !== null && input.volumeRatio >= 2) },
    { id: "vol1", label: "전일 거래량", rule: "전일 거래량의 3배 이상", pass: pass(input.prevVolumeRatio, input.prevVolumeRatio !== null && input.prevVolumeRatio >= 3) },
    { id: "rsi", label: "RSI 14", rule: "55 이상", pass: pass(input.rsi14, input.rsi14 !== null && input.rsi14 >= 55 && input.rsi14 <= 100) },
    { id: "above20", label: "20일선", rule: "종가가 20일선 위", pass: pass(input.ma20GapPct, input.ma20GapPct !== null && input.ma20GapPct > 0) },
    { id: "stack", label: "정배열", rule: "5일선 > 20일선 > 60일선", pass: stack },
  ];
  const required = checks.filter((check) => ["ret1", "vol20", "rsi", "above20"].includes(check.id));
  const failed = checks.some((check) => check.pass === false);
  const requiredMissing = required.some((check) => check.pass === null);
  const extrasMissing = checks.some((check) => check.pass === null);
  const status = failed ? "탈락" : requiredMissing ? "미측정" : extrasMissing ? "필수 통과" : "통과";
  return { checks, status };
}
