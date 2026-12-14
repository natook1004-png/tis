import type { RuntimeEnv } from "./env.js";
import { computeDeltaReport, type AnalysisSnapshotItem, type PortfolioDeltaReport } from "./analysis/delta-report.js";

export async function portfolioDeltaRoute(
  body: Record<string, unknown>,
  env?: RuntimeEnv
): Promise<PortfolioDeltaReport> {
  const currentItems: AnalysisSnapshotItem[] = Array.isArray(body.current)
    ? (body.current as AnalysisSnapshotItem[])
    : [];
  const previousItems: AnalysisSnapshotItem[] = Array.isArray(body.previous)
    ? (body.previous as AnalysisSnapshotItem[])
    : [];

  const symbols = Array.isArray(body.symbols)
    ? body.symbols.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
    : [];

  if (symbols.length > 0 && currentItems.length === 0 && env?.TIS_CACHE) {
    for (const sym of symbols) {
      const currentRaw = await env.TIS_CACHE.get(`summary:${sym}`);
      const prevRaw = await env.TIS_CACHE.get(`summary:prev:${sym}`);

      if (currentRaw) {
        try {
          const parsed = JSON.parse(currentRaw) as Record<string, unknown>;
          const legacy = parsed.legacyScore as { score?: number } | undefined;
          const rev = parsed.reversal256 as { signal?: string } | undefined;
          currentItems.push({
            symbol: sym,
            score: legacy?.score ?? null,
            signal: rev?.signal ?? null,
          });
        } catch {
          // ignore cache parse failure
        }
      }
      if (prevRaw) {
        try {
          const parsedPrev = JSON.parse(prevRaw) as Record<string, unknown>;
          const legacy = parsedPrev.legacyScore as { score?: number } | undefined;
          const rev = parsedPrev.reversal256 as { signal?: string } | undefined;
          previousItems.push({
            symbol: sym,
            score: legacy?.score ?? null,
            signal: rev?.signal ?? null,
          });
        } catch {
          // ignore cache parse failure
        }
      }
    }
  }

  return computeDeltaReport(currentItems, previousItems);
}
