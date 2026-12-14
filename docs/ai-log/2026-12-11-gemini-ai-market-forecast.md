# AI 기반 시장 예측 및 경고 시스템 구현 (2026-12-11)

## 요청
- #158 이슈: AI 기반 시장 예측 및 경고 시스템 구현

## 바꾼 것
- `src/analysis/ai-market-forecast.ts`: 시장 시세 일단위 일봉 데이터를 기반으로 단기 추세 예측(BULLISH/NEUTRAL/BEARISH), 예상 수익률, 일 변동성 및 위험/경고 알림(CRASH_WARNING 등) 생성 엔진 추가.
- `src/analysis-forecast-route.ts`: `/api/market-forecast` 라우트 처리기 작성.
- `src/server.ts`: 공개 읽기 API(`/api/market-forecast`) 연동 및 라우트 등록.
- `test/ai-market-forecast.test.ts`: 상승/하강/기본 데이터 상황별 시장 예측 엔진 및 API 엔드포인트 Vitest 테스트 추가.

## 시험
- `npx vitest run` 및 `npx tsc --noEmit` 통과 확인.

## 위험 및 되돌리는 법
- 주문/매매 로직이나 키/비밀값과는 완전히 분리된 시세 읽기 전용 분석 기능입니다.
- 문제 발생 시 커밋을 revert 하거나 `/api/market-forecast` 엔드포인트 연결을 해제합니다.
