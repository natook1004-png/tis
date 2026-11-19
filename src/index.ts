import { runAnalysisCron } from "./jobs/analysis.js";
import { logError } from "./log.js";
import { ANALYSIS_CRON } from "./macro/panel.js";
import { runtimeEnv } from "./env.js";
import { handleRequest, handleScheduled } from "./server.js";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    void ctx;
    return handleRequest(request, env);
  },
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const job =
      controller.cron === ANALYSIS_CRON
        ? runAnalysisCron(runtimeEnv(env))
        : handleScheduled(env, new Date(controller.scheduledTime));
    ctx.waitUntil(
      job.catch((error: unknown) => {
        logError({ message: "scheduled job failed", cron: controller.cron, error: error instanceof Error ? error.message : "error" });
      }),
    );
  },
} satisfies ExportedHandler<Env>;
