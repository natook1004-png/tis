# 2026-12-08 Gemini 모의투자 데이터 저장 및 통계 분석 API 추가

## 요청
사용자의 모의투자 데이터를 분석하고 통계를 조회할 수 있는 API (`/api/paper/stats`) 구현.

## 조사 출처 및 사용자 이점
- 조사 출처: OptionScope (https://news.ycombinator.com/item?id=42032813)
- 사용자 이점: 누적된 모의투자 기록의 승률, 수익인자(Profit Factor), 전략별 PnL 및 평균 손익 통계를 한눈에 확인하여 전략 성능을 검증하고 투자 신뢰성을 향상시킵니다.

## 바꾼 것
1. `src/paper/analytics.ts`: 모의투자 기록 통계 계산 함수 (`analyzePaperTrades`, `paperAnalytics`) 신규 추가.
2. `src/server.ts`: GET `/api/paper/stats` 엔드포인트 및 `PUBLIC_READ_PATHS` 추가.
3. `test/paper-analytics.test.ts`: 통계 계산 함수 관련 단위 테스트 추가.

## 시험
- `npx vitest run test/paper-analytics.test.ts` 통과
- `npx tsc --noEmit` 통과

## 남은 일·위험
- 위험: 읽기 전용 통계 기능으로 트레이딩 주문 및 리스크 제어 영역에는 영향을 주지 않음.
