export type Quality = "MEASURED" | "PARTIAL" | "UNMEASURED";

export const finiteNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

export const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export const mean = (values: readonly number[]): number | null =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export const upper = (value: unknown): string => String(value ?? "").trim().toUpperCase();

/** Kiwoom sends amounts as strings. Blank is missing, never zero. */
export const parseKiwoomNumber = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/,/g, "");
  if (!text || text === "+" || text === "-") return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
};

export const qualityOf = (measured: number, total: number): Quality => {
  if (total <= 0 || measured <= 0) return "UNMEASURED";
  if (measured < total) return "PARTIAL";
  return "MEASURED";
};
