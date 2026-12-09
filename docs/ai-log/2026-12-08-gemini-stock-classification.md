# 2026-12-08 Gemini 주식 분류 자동화

## 요청
- 이슈 #68: yfinance API를 기반으로 주식의 섹터와 산업 정보를 자동으로 가져오고 캐시하여 반복 호출을 최소화하는 주식 분류 기능 구현

## 바꾼 것
- `src/market/stockClassifier.ts`: 주식의 섹터/산업 정보 조회 및 TTL 캐싱을 지원하는 `StockClassifier` 클래스 구현
- `test/stockClassifier.test.ts`: 캐시 히트, TTL 만료, 오류 시 fallback 및 다중 조회에 대한 단위 테스트 작성
- `docs/learning/rules.jsonl`: 주식 섹터/산업 분류 캐싱 및 null fallback 규칙 추가

## 시험
- `npx vitest run test/stockClassifier.test.ts`
- `npx tsc --noEmit`

## 남은 일·위험
- 현재 인메모리 Map 캐시 기반이며, Worker 영속 캐시가 필요한 경우 KV 바인딩 인터페이스로 확장 가능
