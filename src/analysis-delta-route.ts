import type { RuntimeEnv } from './env.js';
import {
  calculatePortfolioDelta,
  type AnalysisSnapshot,
  type PortfolioDeltaReport,
} from './analysis/delta-report.js';

export async function deltaReportRoute(
  env: RuntimeEnv,
  body: Record<string, unknown>
): Promise<PortfolioDeltaReport & { orderPlaced: false }> {
  let previous: AnalysisSnapshot[] = [];
  let current: AnalysisSnapshot[] = [];

  if (Array.isArray(body.previous)) {
    previous = body.previous as AnalysisSnapshot[];
  }
  if (Array.isArray(body.current)) {
    current = body.current as AnalysisSnapshot[];
  }

  // 캐시된 요약(summary)이 있고 이전 데이터가 비어있는 경우 KV에서 보충
  if (!previous.length && current.length) {
    for (const curr of current) {
      if (!curr?.symbol) continue;
      const cachedRaw = await env.TIS_CACHE.get(`summary:${curr.symbol.toUpperCase()}`);
      if (cachedRaw) {
        try {
          const parsed = JSON.parse(cachedRaw) as Record<string, unknown>;
          const legacy = parsed.legacyScore as Record<string, unknown> | undefined;
          const alpha = parsed.alpha as Record<string, unknown> | undefined;
          previous.push({
            symbol: curr.symbol,
            score: typeof legacy?.score === 'number' ? legacy.score : null,
            quality: typeof legacy?.quality === 'string' ? legacy.quality : null,
            signal: typeof alpha?.status === 'string' ? alpha.status : null,
          });
        } catch {
          // ignore cache parse error
        }
      }
    }
  }

  const report = calculatePortfolioDelta(previous, current);
  return {
    ...report,
    orderPlaced: false as const,
  };
}
