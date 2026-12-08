# 작업 기록: 선택적 기능 추출(Selective Feature Extraction) 지원

## 1. 요청
- 다운스트림 모델 및 프로덕션 환경에서 필요한 특성만 효율적으로 연산할 수 있도록 선택적 기능 추출 지원 (#71)

## 2. 바꾼 것
- `src/analysis/selective-features.ts`: `extractSelectiveFeatures` 함수 추가 (시장 구조, 이동평균 지표, 변동성, 모멘텀 선택적 계산)
- `test/selective-features.test.ts`: 선택적 연산 기능 검증 단위 테스트 작성

## 3. 시험
- `npx vitest run test/selective-features.test.ts` (통과)
- `npx tsc --noEmit` (통과)

## 4. 남은 일 및 위험
- 트레이딩 주문 로직이나 위험 한도 설정에는 일절 관여하지 않는 분석 모듈입니다.
