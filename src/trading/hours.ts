import type { Quality } from "../number.js";

export type Market = "KR" | "US" | "CRYPTO";

const KR_HOLIDAYS = new Set([
  "2026-01-01",
  "2026-02-16",
  "2026-02-17",
  "2026-02-18",
  "2026-03-02",
  "2026-05-05",
  "2026-05-24",
  "2026-05-25",
  "2026-06-06",
  "2026-08-17",
  "2026-09-24",
  "2026-09-25",
  "2026-09-26",
  "2026-10-05",
  "2026-10-09",
  "2026-12-25",
  "2027-01-01",
  "2027-02-06",
  "2027-02-07",
  "2027-02-08",
  "2027-02-09",
  "2027-03-01",
  "2027-05-05",
  "2027-05-13",
  "2027-06-07",
  "2027-08-16",
  "2027-09-14",
  "2027-09-15",
  "2027-09-16",
  "2027-10-04",
  "2027-10-11",
  "2027-12-27",
]);

const US_HOLIDAYS = new Set([
  "2026-01-01",
  "2026-01-19",
  "2026-02-16",
  "2026-04-03",
  "2026-05-25",
  "2026-06-19",
  "2026-07-03",
  "2026-09-07",
  "2026-11-26",
  "2026-12-25",
  "2027-01-01",
  "2027-01-18",
  "2027-02-15",
  "2027-03-26",
  "2027-05-31",
  "2027-06-18",
  "2027-07-05",
  "2027-09-06",
  "2027-11-25",
  "2027-12-24",
]);

export type SessionStatus = {
  market: Market;
  open: boolean;
  sessionDate: string;
  quality: Quality;
  reason: string;
};

export function marketOfSymbol(symbol: string): Market {
  const upper = symbol.trim().toUpperCase();
  if (/^\d{6}(\.(KS|KQ))?$/.test(upper)) return "KR";
  if (/^[A-Z0-9]{2,12}(USDT|USDC)$/.test(upper)) return "CRYPTO";
  return "US";
}

export function sessionStatus(market: Market, now: Date): SessionStatus {
  if (market === "CRYPTO") return { market, open: true, sessionDate: now.toISOString().slice(0, 10), quality: "MEASURED", reason: "OPEN_24_7" };
  const timeZone = market === "KR" ? "Asia/Seoul" : "America/New_York";
  const parts = zonedParts(now, timeZone);
  const sessionDate = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  const holidays = market === "KR" ? KR_HOLIDAYS : US_HOLIDAYS;
  if (parts.year !== 2026 && parts.year !== 2027) {
    return { market, open: false, sessionDate, quality: "UNMEASURED", reason: "HOLIDAY_CALENDAR_UNMEASURED" };
  }
  if (parts.weekday === "Sat" || parts.weekday === "Sun") {
    return { market, open: false, sessionDate, quality: "MEASURED", reason: "WEEKEND" };
  }
  if (holidays.has(sessionDate)) {
    return { market, open: false, sessionDate, quality: "MEASURED", reason: "HOLIDAY" };
  }
  const minutes = parts.hour * 60 + parts.minute;
  const open = market === "KR" ? minutes >= 9 * 60 && minutes < 15 * 60 + 30 : minutes >= 9 * 60 + 30 && minutes < 16 * 60;
  return { market, open, sessionDate, quality: "MEASURED", reason: open ? "OPEN" : "CLOSED" };
}

function zonedParts(now: Date, timeZone: string) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(format.formatToParts(now).map((part) => [part.type, part.value]));
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: Number(parts.minute),
    weekday: parts.weekday ?? "",
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
