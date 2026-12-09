import { describe, it, expect, vi } from 'vitest';
import { StockClassifier } from '../src/market/stockClassifier';

describe('StockClassifier', () => {
  it('주식의 섹터와 산업 정보를 정상적으로 조회하고 캐싱한다', async () => {
    const mockFetcher = vi.fn().mockResolvedValue({
      sector: 'Technology',
      industry: 'Consumer Electronics',
    });

    const classifier = new StockClassifier({
      ttlMs: 5000,
      fetcher: mockFetcher,
    });

    const res1 = await classifier.getClassification('AAPL');
    expect(res1.symbol).toBe('AAPL');
    expect(res1.sector).toBe('Technology');
    expect(res1.industry).toBe('Consumer Electronics');
    expect(mockFetcher).toHaveBeenCalledTimes(1);

    // 캐시 히트 검증
    const res2 = await classifier.getClassification('AAPL');
    expect(res2).toEqual(res1);
    expect(mockFetcher).toHaveBeenCalledTimes(1);
  });

  it('TTL 만료 후 새롭게 fetch한다', async () => {
    let time = 1000;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => time);

    const mockFetcher = vi.fn().mockResolvedValue({
      sector: 'Technology',
      industry: 'Software',
    });

    const classifier = new StockClassifier({
      ttlMs: 1000,
      fetcher: mockFetcher,
    });

    await classifier.getClassification('MSFT');
    expect(mockFetcher).toHaveBeenCalledTimes(1);

    time += 1500;
    await classifier.getClassification('MSFT');
    expect(mockFetcher).toHaveBeenCalledTimes(2);

    nowSpy.mockRestore();
  });

  it('fetcher 예외 발생 시 null 값으로 fallback 처리한다', async () => {
    const mockFetcher = vi.fn().mockRejectedValue(new Error('Network error'));

    const classifier = new StockClassifier({
      fetcher: mockFetcher,
    });

    const res = await classifier.getClassification('INVALID');
    expect(res.symbol).toBe('INVALID');
    expect(res.sector).toBeNull();
    expect(res.industry).toBeNull();
  });

  it('getClassificationMany를 통해 여러 종목을 병렬 조회한다', async () => {
    const mockFetcher = vi.fn().mockImplementation(async (sym: string) => {
      if (sym === 'AAPL') return { sector: 'Tech', industry: 'Hardware' };
      if (sym === 'JNJ') return { sector: 'Healthcare', industry: 'Pharma' };
      return { sector: null, industry: null };
    });

    const classifier = new StockClassifier({ fetcher: mockFetcher });
    const results = await classifier.getClassificationMany(['AAPL', 'JNJ']);

    expect(results.get('AAPL')?.sector).toBe('Tech');
    expect(results.get('JNJ')?.sector).toBe('Healthcare');
    expect(classifier.getCacheSize()).toBe(2);
  });
});
