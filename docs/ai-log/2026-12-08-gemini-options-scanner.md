# 2026-12-08 Gemini - 실시간 옵션 스캐너

- 요청: 실시간 옵션 스캐너(Live Options Scanner) 기능 구현
- 바꾼 것:
  - `src/analysis/options.ts`: 옵션 체인의 Put-Call Ratio(PCR), Black-Scholes Greeks(Delta, Gamma, Theta, Vega), Max Pain 가격 및 이상 거래(Unusual Activity)를 감지하는 분석 모듈 추가
  - `src/server.ts`: GET 및 POST `/api/options/scan` 엔드포인트 연결 및 `PUBLIC_READ_PATHS` 추가
  - `test/options.test.ts`: 옵션 그릭스, 누적 분포 함수, Max Pain, 이상 거래 감지에 대한 비동기/단위 테스트 추가
- 시험:
  - `npx vitest run` 통과
  - `npx tsc --noEmit` 통과
- 남은 일·위험: 시세 조회용 읽기 전용 기능으로 실제 트레이딩 계층(`src/trading`)에는 영향을 미치지 않음.
