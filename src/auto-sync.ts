import { RuntimeEnv } from "./env.js";
import { readJson } from "./http.js";
import { syncUserTrades } from "./sync/user-trades.js";

/**
 * Handles manual data synchronization requests.
 * Expected body: { userId: string }
 * Returns a status object indicating success or failure.
 */
export async function autoSync(env: RuntimeEnv, body: Record<string, unknown>) {
  const userId = String(body.userId ?? "");
  if (!userId) {
    return { success: false, error: "USER_ID_REQUIRED" };
  }
  try {
    await syncUserTrades(env, userId);
    return { success: true, userId };
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    return { success: false, error: err };
  }
}
