import { describe, expect, it } from 'vitest';
import { calculatePortfolioDelta, type AnalysisSnapshot } from '../src/analysis/delta-report.js';
import { deltaReportRoute } from '../src/analysis-delta-route.js';

describe('Portfolio Delta Report', () => {
  it('이전 분석과 현재 분석의 차이를 올바르게 계산한다', () => {
    const previous: AnalysisSnapshot[] = [
      {
        symbol: '005930',
        price: 70000,
        score: 65,
        stance: 'neutral',
        signal: 'WAIT',
        indicators: { rsi14: 45, volumeRatio: 1.0, ma20GapPct: 1.2 },
      },
      {
        symbol: '000660',
        price: 120000,
        score: 80,
        stance: 'bullish',
        indicators: { rsi14: 68, volumeRatio: 1.5 },
      },
    ];

    const current: AnalysisSnapshot[] = [
      {
        symbol: '005930',
        price: 74000,
        score: 75,
        stance: 'bullish',
        signal: 'BUY_READY',
        indicators: { rsi14: 72, volumeRatio: 2.2, ma20GapPct: 4.5 },
      },
      {
        symbol: '000660',
        price: 115000,
        score: 72,
        stance: 'neutral',
        indicators: { rsi14: 55, volumeRatio: 0.8 },
      },
    ];

    const report = calculatePortfolioDelta(previous, current);

    expect(report.itemCount).toBe(2);
    expect(report.summary.improvedCount).toBe(1);
    expect(report.summary.deterioratedCount).toBe(1);
    expect(report.summary.topGainers[0].symbol).toBe('005930');
    expect(report.summary.topGainers[0].diffPct).toBeCloseTo(5.71, 1);
    expect(report.summary.topDecliners[0].symbol).toBe('000660');

    const item005930 = report.items.find((item) => item.symbol === '005930');
    expect(item005930).toBeDefined();
    expect(item005930?.scoreChange.diff).toBe(10);
    expect(item005930?.stanceChange.changed).toBe(true);
    expect(item005930?.signalChange.changed).toBe(true);
    expect(item005930?.indicatorChanges.rsi?.diff).toBe(27);
    expect(item005930?.significantChanges).toContain('RSI 70 과매수 구간 진입');
    expect(item005930?.significantChanges).toContain('거래량 비율 200% 이상 급증');
  });

  it('deltaReportRoute에서 기본 분석 결과를 반환하고 orderPlaced는 false여야 한다', async () => {
    const mockEnv = {
      TIS_CACHE: {
        get: async () => null,
        put: async () => {},
      },
    } as unknown as import('../src/env.js').RuntimeEnv;

    const body = {
      previous: [{ symbol: 'AAPL', price: 150, score: 70 }],
      current: [{ symbol: 'AAPL', price: 160, score: 75 }],
    };

    const result = await deltaReportRoute(mockEnv, body);
    expect(result.orderPlaced).toBe(false);
    expect(result.itemCount).toBe(1);
    expect(result.items[0].priceChange.diff).toBe(10);
    expect(result.items[0].scoreChange.diff).toBe(5);
  });
});
