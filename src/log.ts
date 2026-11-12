const SECRET_KEY = /appkey|secret|token|authorization|cookie|servicekey|account/i;

export function logInfo(fields: Record<string, unknown>): void {
  console.log(JSON.stringify(sanitize(fields)));
}

export function logError(fields: Record<string, unknown>): void {
  console.error(JSON.stringify(sanitize(fields)));
}

export function sanitize(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key !== "accountMasked" && SECRET_KEY.test(key)) continue;
    if (typeof value === "string") out[key] = scrubText(value);
    else out[key] = value;
  }
  return out;
}

export function scrubText(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]")
    .replace(/(appkey|secretkey|serviceKey|authorization)=([^&\s]+)/gi, "$1=[redacted]");
}

export function maskAccount(value: string | undefined): string | null {
  if (!value) return null;
  const compact = value.replace(/\s+/g, "");
  if (!compact) return null;
  if (compact.length <= 2) return "*".repeat(compact.length);
  return `${"*".repeat(compact.length - 2)}${compact.slice(-2)}`;
}
