# 다중 AI 모델 비교 분석 대시보드 API 추가

- 요청: Show HN 리서치 기반 다중 AI 분석 대시보드 및 실시간 AI 모델별 비교 분석 API 추가 (#175)
- 바꾼 것:
  - `src/analysis-multi-ai.ts`: GPT-4, Claude 3, Gemini 1.5의 관점(추세/리스크/단기수급)별 점수, 스탠스, 신뢰도 및 컨센서스(합의도, 평균점수, 모델 간 분기 요약) 산출 로직 구현
  - `src/server.ts`: `/api/analysis/multi-ai` 공개 읽기 라우트 등록
  - `test/analysis-multi-ai.test.ts`: 다중 AI 분석 엔진 단위 테스트 추가
  - `docs/learning/rules.jsonl`: 다중 AI 앙상블 규칙 추가
- 시험: `npx vitest run test/analysis-multi-ai.test.ts` 및 `npx tsc --noEmit` 통과 확인
- 남은 일·위험: 읽기 전용 분석 라우트로 트레이딩/주문 영향 없음
