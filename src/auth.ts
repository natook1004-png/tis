import { maskAccount } from "./log.js";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export async function timingSafeStringEqual(left: string, right: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  const leftBytes = new Uint8Array(leftHash);
  const rightBytes = new Uint8Array(rightHash);
  let difference = 0;
  for (let index = 0; index < leftBytes.length; index += 1) {
    difference |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }
  return difference === 0;
}

export function presentedKey(request: Request): string {
  const header = request.headers.get("authorization") ?? request.headers.get("x-tis-key") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (match?.[1]) return match[1];
  if (!request.headers.get("authorization") && header.trim()) return header.trim();
  return "";
}

export async function authorize(request: Request, env: Env, scope: "read" | "trade"): Promise<void> {
  const presented = presentedKey(request);
  const readKey = env.TIS_READ_KEY?.trim() ?? "";
  const tradeKey = env.TIS_TRADE_KEY?.trim() ?? "";
  if (!readKey || !tradeKey) throw new HttpError(503, "KEYS_NOT_CONFIGURED");
  if (await timingSafeStringEqual(readKey, tradeKey)) throw new HttpError(503, "KEYS_MUST_DIFFER");
  if (!presented) throw new HttpError(401, "AUTH_REQUIRED");
  const readMatch = await timingSafeStringEqual(presented, readKey);
  const tradeMatch = await timingSafeStringEqual(presented, tradeKey);
  if (scope === "trade") {
    if (tradeMatch) return;
    if (readMatch) throw new HttpError(403, "READ_KEY_CANNOT_TRADE");
    throw new HttpError(401, "AUTH_FAILED");
  }
  if (readMatch || tradeMatch) return;
  throw new HttpError(401, "AUTH_FAILED");
}

export function accountMasked(env: { KIWOOM_ACCOUNT_NO?: string }): string | null {
  return maskAccount(env.KIWOOM_ACCOUNT_NO);
}
