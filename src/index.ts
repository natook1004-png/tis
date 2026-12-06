import { runAnalysisCron } from "./jobs/analysis.js";
import { runPaperDailySnapshot } from "./jobs/paper-daily.js";
import { scheduledJobs } from "./jobs/schedule.js";
import { logError } from "./log.js";
import { runtimeEnv } from "./env.js";
import { loadDailyBars } from "./market/router.js";
import { handleRequest, handleScheduled } from "./server.js";
import { recordLensSignals, refreshComparePreset } from "./lens/route.js";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    void ctx;
    return handleRequest(request, env);
  },
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const now = new Date(controller.scheduledTime);
    // 일마다 따로 실패를 잡는다: 분석·기록이 실패해도 기존 모의매매(trade)는 그대로 돈다.
    for (const name of scheduledJobs(controller.cron, controller.scheduledTime)) {
      const job =
        name === "trade"
          ? handleScheduled(env, now)
          : name === "analysis"
            ? runAnalysisCron(runtimeEnv(env))
            : name === "lens"
              ? recordLensSignals(env.TIS_CACHE)
              : name === "lens-compare"
                ? refreshComparePreset(env.TIS_CACHE, runtimeEnv(env))
            : (() => {
                const rt = runtimeEnv(env);
                return runPaperDailySnapshot(rt, now, async (symbol) => (await loadDailyBars(rt, symbol)).bars);
              })();
      ctx.waitUntil(
        Promise.resolve(job).catch((error: unknown) => {
          logError({ message: "scheduled job failed", job: name, cron: controller.cron, error: error instanceof Error ? error.message : "error" });
        }),
      );
    }
  },
} satisfies ExportedHandler<Env>;
