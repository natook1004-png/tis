// 크론 한 개로 여러 일을 나눠 돌린다 (2026-11-26).
// Cloudflare 무료 요금제는 계정당 크론 5개라(도구박스 1·영학AI 3·tis 1) tis는 "*/15 * * * *" 하나만 쓴다.
// 11-22 커밋 c5f9480에서 크론이 15분 하나로 바뀌며 07:30 분석(30 22 * * 1-5)이 멈췄던 것을 여기서 되살린다.
import { ANALYSIS_CRON } from "../macro/panel.js";

export type ScheduledJob = "trade" | "analysis" | "paper-daily" | "lens" | "lens-compare";

export function scheduledJobs(cron: string, scheduledTime: number): ScheduledJob[] {
  if (cron === ANALYSIS_CRON) return ["analysis"];
  const d = new Date(scheduledTime);
  const jobs: ScheduledJob[] = ["trade"];
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const weekday = d.getUTCDay();
  // 분석: 평일(UTC 월~금) 22:30 칸 = 한국 07:30
  if (h === 22 && m >= 30 && m < 45 && weekday >= 1 && weekday <= 5) jobs.push("analysis");
  // 모의투자 하루 기록: 매일 UTC 00:00 칸 = 한국 09:00 (코인은 주말에도 돈다)
  if (h === 0 && m < 15) jobs.push("paper-daily");
  // AI 렌즈 모의 기록: 4시간봉이 닫히는 UTC 0·4·8·12·16·20시 칸(5분 뒤부터, 공개 시세가 확정봉을 내준 뒤)
  if (h % 4 === 0 && m >= 5 && m < 20) jobs.push("lens");
  // AI 렌즈 규칙 vs AI 비교(무료 AI): 매시 45분 칸에 프리셋 하나씩 계산해 저장(2026-12-06)
  if (m >= 45) jobs.push("lens-compare");
  return jobs;
}
