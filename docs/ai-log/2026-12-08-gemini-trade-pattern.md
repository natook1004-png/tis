# 작업 기록: AI 기반 거래 패턴 분석 기능 추가

- 날짜: 2026-12-08
- 도구: gemini

## 요청
사용자의 거래 패턴(승률, 손익비, 연속 손실, 뇌동매매/과도한 매매 위험)을 분석하여 피드백을 제공하는 AI 기반 거래 패턴 분석 기능 구현.

## 바꾼 것
- `src/analysis/trade-pattern.ts`: 거래 기록을 받아 승률, Profit Factor, 최대 연속 승/패, 과도한 매매(Overtrading), 뇌동매매(Revenge trading) 위험 감지 및 맞춤 피드백 메시지를 생성하는 분석 로직 구현.
- `src/server.ts`: GET/POST `/api/analysis/trade-pattern` API 경로 추가 및 `PUBLIC_READ_PATHS` 등록.
- `test/trade-pattern.test.ts`: 패턴 분석 로직에 대한 단위 테스트 추가.
- `docs/learning/rules.jsonl`: 거래 패턴 분석 규칙 관련 학습 기록 추가.

## 시험
- `npx vitest run test/trade-pattern.test.ts` 통과.
- `npx tsc --noEmit` 타입 검사 통과.

## 남은 일·위험
- 없음 (읽기 전용 분석 API로 주문/잔고/위험 한도에 영향 미치지 않음).
