import { describe, it, expect } from 'vitest';
import { extractSelectiveFeatures } from '../src/analysis/selective-features.js';

describe('extractSelectiveFeatures', () => {
  const mockSeries = {
    close: Array.from({ length: 60 }, (_, i) => 100 + i),
    high: Array.from({ length: 60 }, (_, i) => 102 + i),
    low: Array.from({ length: 60 }, (_, i) => 98 + i),
  };

  it('옵션이 비어 있으면 빈 객체를 반환해야 함', () => {
    const result = extractSelectiveFeatures(mockSeries, {});
    expect(result).toEqual({});
  });

  it('includeMarketStructure 옵션 지정 시 시장 구조 특성만 추출되어야 함', () => {
    const result = extractSelectiveFeatures(mockSeries, { includeMarketStructure: true });
    expect(result.marketStructure).toBeDefined();
    expect(result.marketStructure?.trend).toBe('UPTREND');
    expect(result.indicators).toBeUndefined();
    expect(result.volatility).toBeUndefined();
  });

  it('선택한 특성 조합(지표 및 변동성)만 정확히 계산되어야 함', () => {
    const result = extractSelectiveFeatures(mockSeries, {
      includeIndicators: true,
      includeVolatility: true,
    });
    expect(result.marketStructure).toBeUndefined();
    expect(result.indicators?.sma20).toBeDefined();
    expect(result.indicators?.sma50).toBeDefined();
    expect(result.volatility?.rangePercent).toBeGreaterThan(0);
    expect(result.momentum).toBeUndefined();
  });
});
