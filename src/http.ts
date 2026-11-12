import { HttpError } from "./auth.js";
import type { ExecutionState } from "./trading/mode.js";

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export function withExecution<T extends Record<string, unknown>>(body: T, execution: ExecutionState): T & ExecutionState {
  return { ...body, ...execution, orderPlaced: false };
}

export async function readJson(request: Request): Promise<unknown> {
  const advertised = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(advertised) && advertised > 1_000_000) throw new HttpError(413, "BODY_TOO_LARGE");
  const text = await request.text();
  if (text.length > 1_000_000) throw new HttpError(413, "BODY_TOO_LARGE");
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "BAD_JSON");
  }
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "BODY_MUST_BE_OBJECT");
  return value as Record<string, unknown>;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.code, tradeExecution: false, noTrade: true, orderPlaced: false }, error.status);
  const message = error instanceof Error ? error.message : "INTERNAL";
  if (message === "LOCK_HELD" || message === "LOCK_CONFLICT") {
    return json({ error: message, tradeExecution: false, noTrade: true, orderPlaced: false }, 409);
  }
  return json({ error: "INTERNAL", tradeExecution: false, noTrade: true, orderPlaced: false }, 500);
}
