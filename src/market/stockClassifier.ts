import yahooFinance from 'yahoo-finance2';

export interface StockClassification {
  symbol: string;
  sector: string | null;
  industry: string | null;
  fetchedAt: number;
}

export interface StockClassificationFetcher {
  (symbol: string): Promise<{ sector?: string | null; industry?: string | null }>;
}

export interface StockClassifierOptions {
  ttlMs?: number;
  fetcher?: StockClassificationFetcher;
}

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 기본 24시간 캐싱

export class StockClassifier {
  private cache = new Map<string, StockClassification>();
  private ttlMs: number;
  private fetcher: StockClassificationFetcher;

  constructor(options?: StockClassifierOptions) {
    this.ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
    this.fetcher = options?.fetcher ?? this.defaultFetcher;
  }

  private async defaultFetcher(symbol: string): Promise<{ sector?: string | null; industry?: string | null }> {
    try {
      // @ts-ignore yahoo-finance2 typings
      const res = await yahooFinance.quoteSummary(symbol, { modules: ['assetProfile'] });
      const assetProfile = (res as { assetProfile?: { sector?: string; industry?: string } }).assetProfile;
      return {
        sector: assetProfile?.sector ?? null,
        industry: assetProfile?.industry ?? null,
      };
    } catch {
      return { sector: null, industry: null };
    }
  }

  public async getClassification(symbol: string): Promise<StockClassification> {
    const upperSymbol = symbol.trim().toUpperCase();
    const cached = this.cache.get(upperSymbol);
    const now = Date.now();

    if (cached && now - cached.fetchedAt < this.ttlMs) {
      return cached;
    }

    try {
      const data = await this.fetcher(upperSymbol);
      const result: StockClassification = {
        symbol: upperSymbol,
        sector: data.sector ?? null,
        industry: data.industry ?? null,
        fetchedAt: now,
      };
      this.cache.set(upperSymbol, result);
      return result;
    } catch {
      const fallback: StockClassification = {
        symbol: upperSymbol,
        sector: null,
        industry: null,
        fetchedAt: now,
      };
      this.cache.set(upperSymbol, fallback);
      return fallback;
    }
  }

  public async getClassificationMany(symbols: string[]): Promise<Map<string, StockClassification>> {
    const results = new Map<string, StockClassification>();
    const promises = symbols.map(async (sym) => {
      const classification = await this.getClassification(sym);
      results.set(sym.trim().toUpperCase(), classification);
    });
    await Promise.all(promises);
    return results;
  }

  public clearCache(): void {
    this.cache.clear();
  }

  public getCacheSize(): number {
    return this.cache.size;
  }
}
