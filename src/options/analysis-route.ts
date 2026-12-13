import { RuntimeEnv } from "../env.js";
import { calculateGamma, level1Analysis } from "../analysis-options.js";

export async function optionsAnalysisRoute(env: RuntimeEnv, url: URL) {
  const ticker = String(url.searchParams.get("ticker") ?? "").toUpperCase();
  const expiry = url.searchParams.get("expiry") ?? undefined;
  const strikeParam = url.searchParams.get("strike");
  const type = url.searchParams.get("type") as "call" | "put" | undefined;

  const strike = strikeParam ? Number(strikeParam) : undefined;

  const input = { ticker, expiry, strike, type };

  const gamma = calculateGamma(input);
  const level1 = level1Analysis(input);

  return { ticker, expiry, strike, type, gamma, level1 };
}
