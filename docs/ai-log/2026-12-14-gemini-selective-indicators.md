# 2026-12-14 기술적 지표 선택적 계산 기능 구현

## 요청
기술적 지표의 선택적 계산 기능을 추가하여 필요한 지표만 선택해서 연산하도록 구현 (이슈 #148).

## 바꾼 것
- `src/analysis/selective-indicators.ts`: 지표 선택 옵션에 따른 가변 지표 계산 엔진 구현.
- `src/analysis-selective-routes.ts`: API 핸들러 `selectiveIndicatorsRoute` 추가.
- `src/server.ts`: POST `/api/analysis/selective-indicators` 엔드포인트 연결.
- `test/selective-indicators.test.ts`: 단위 테스트 추가.

## 시험
- `npx vitest run test/selective-indicators.test.ts` 통과.
- `npx tsc --noEmit` 통과.

## 남은 일·위험
- 위험 요소 없음. 기존 API 및 분석 로직에 영향을 주지 않는 신규 엔드포인트 추가.
