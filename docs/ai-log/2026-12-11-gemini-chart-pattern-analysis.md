# AI 기반 차트 패턴 분석 기능 구현 (2026-12-11)

## 1. 요청
- 이슈 #147: [리서치] tis 기능: AI 기반 차트 패턴 분석
- 다양한 캔들 차트 패턴(이중 바닥, 이중 천장, 헤드앤숄더, 역헤드앤숄더, 삼각 수렴 등)을 자동으로 분석하여 지지/저항/넥라인/목표가 및 신뢰도를 제공하는 엔진 구현 및 읽기 API 연동.

## 2. 바꾼 것
- `src/analysis/chart-patterns.ts`: 로컬 극점(Extrema) 검출 알고리즘 및 5대 핵심 차트 패턴 인식기(`analyzeChartPatterns`, `findExtrema`) 신설. TIS 화이트페이퍼 원칙 준수(UNMEASURED, PARTIAL, null 값 보존).
- `src/analysis-chart-patterns.ts`: 심볼 또는 입력 바 데이터를 정규화하여 차트 패턴 분석을 수행하는 라우트 모듈 신설.
- `src/server.ts`: GET/POST `/api/analysis/chart-patterns` 엔드포인트 및 `PUBLIC_READ_PATHS` 등록.
- `test/analysis-chart-patterns.test.ts`: 이중 바닥/천장 감지 및 라우트 동작 검증 단위 테스트 작성.

## 3. 시험
- `npx vitest run test/analysis-chart-patterns.test.ts` 통과
- `npx tsc --noEmit` 통과

## 4. 남은 일 및 위험
- 순수 분석 및 조회 전용 기능으로 주문이나 자금 위험 없음.
