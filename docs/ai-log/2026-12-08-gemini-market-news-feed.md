# 작업 기록: 실시간 시장 뉴스 피드 기능 추가

- 날짜: 2026-12-08
- 도구: Gemini

## 요청
- 이슈 #92: 실시간 시장 뉴스 피드 기능 추가 (GET /api/news 경로 및 관련 뉴스 조회 모듈 작성)

## 바꾼 것
- `src/news/feed.ts`: 실시간 시장 뉴스 피드 데이터 조회 모듈 추가 (종목 필터링 및 개수 제한 기능)
- `src/server.ts`: GET `/api/news` 공개 읽기 API 경로 추가 및 `PUBLIC_READ_PATHS` 등록
- `test/news.test.ts`: 뉴스 피드 모듈 조회, 티커 필터링, 개수 제한 및 HTTP 엔드포인트 단위 테스트 작성

## 시험
- `npx vitest run test/news.test.ts` 통과
- `npx tsc --noEmit` 통과

## 남은 일·위험
- 위험 요소 없음 (주문 경로 및 리스크 제어 코드는 수정하지 않는 읽기 전용 서비스 기능)
