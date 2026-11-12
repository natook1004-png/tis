import { logError } from "./log.js";
import { handleRequest, handleScheduled } from "./server.js";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    void ctx;
    return handleRequest(request, env);
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      handleScheduled(env).catch((error: unknown) => {
        logError({ message: "scheduled strategy failed", error: error instanceof Error ? error.message : "error" });
      }),
    );
  },
} satisfies ExportedHandler<Env>;
