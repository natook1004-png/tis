export interface NewsItem {
  id: string;
  title: string;
  publisher: string;
  link: string;
  providerPublishTime: number;
  type: "ARTICLE" | "VIDEO";
  relatedTickers: string[];
  summary?: string;
}

export const MOCK_NEWS_ITEMS: NewsItem[] = [
  {
    id: "news-001",
    title: "한국은행 기준금리 동결 발표 및 시장 영향 분석",
    publisher: "금융뉴스",
    link: "https://finance.example.com/news/001",
    providerPublishTime: Date.now() - 1000 * 60 * 30,
    type: "ARTICLE",
    relatedTickers: ["005930", "000660", "KOSPI"],
    summary: "금융통화위원회가 기준금리를 현 수준으로 동결하기로 결정했습니다."
  },
  {
    id: "news-002",
    title: "글로벌 반도체 업항 회복세 지속… 주요 종목 강세",
    publisher: "글로벌증시",
    link: "https://finance.example.com/news/002",
    providerPublishTime: Date.now() - 1000 * 60 * 90,
    type: "ARTICLE",
    relatedTickers: ["NVDA", "005930", "000660", "SOXX"],
    summary: "AI 반도체 수요 증가로 주요 반도체 제조업체들의 실적 전망이 상향 조정되었습니다."
  },
  {
    id: "news-003",
    title: "미국 연준 FOMC 의사록 공개: 물가 안정 집중 강조",
    publisher: "글로벌마켓",
    link: "https://finance.example.com/news/003",
    providerPublishTime: Date.now() - 1000 * 60 * 180,
    type: "ARTICLE",
    relatedTickers: ["SPY", "QQQ", "TLT"],
    summary: "연방준비제도는 인플레이션 둔화 추세를 지속 확인하기 위해 신중한 통화정책을 유지할 것임을 밝혔습니다."
  }
];

/**
 * 실시간 시장 뉴스 피드 조회
 */
export async function getNewsFeed(symbol?: string, limit: number = 20): Promise<NewsItem[]> {
  const cap = Math.min(Math.max(limit, 1), 50);
  let items = [...MOCK_NEWS_ITEMS];

  if (symbol && symbol.trim().length > 0) {
    const query = symbol.trim().toUpperCase();
    items = items.filter(
      (item) =>
        item.relatedTickers.some((t) => t.toUpperCase() === query) ||
        item.title.toUpperCase().includes(query)
    );
  }

  return items.slice(0, cap);
}
