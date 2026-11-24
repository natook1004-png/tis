---
name: jarvis-tis-scoring
description: "Apply the TIS (종합투자점수 / Comprehensive Investment Score) framework correctly when scoring stocks, reviewing the whitepaper, or doing FVP (정밀점검) review — a rules-based investment scoring system currently at v15.15-Rev5. Use this whenever the user mentions TIS, 종합투자점수, Discovery Score, FVP 정밀점검, the 11-persona expert council, or asks to score/screen a stock candidate. Enforces data-reliability tagging and flags overconfident language, since the actual scoring weights and rules live in the user's whitepaper, not in this skill."
---

# TIS (종합투자점수) 적용 스킬

TIS는 사용자가 직접 계속 발전시키고 있는 규칙 기반 투자 프레임워크입니다
(현재 v15.15-Rev5, v12.4부터 이어져온 버전).

**중요한 원칙**: 이 스킬은 채점 공식이나 가중치 숫자를 담고 있지 않습니다.
실제 룰/가중치/팩터는 사용자의 화이트페이퍼 문서에 있습니다. Claude는
공식을 추측하거나 임의로 채우지 않고, 반드시 사용자가 제공한 최신 화이트페이퍼/
업데이트 내용을 기준으로 작업합니다.

## 언제 사용하나

- 신규 종목 후보를 TIS/Discovery Score로 스크리닝할 때
- 월간 FVP(정밀점검) 리뷰를 진행할 때
- TIS 화이트페이퍼 챕터를 검토/수정할 때
- 11-페르소나 전문가 위원회(Council of Lenses) 관점 분석이 필요할 때
- 41종목 DCA 포트폴리오 관련 검토

## 작업 전 항상 확인할 것

1. **최신 화이트페이퍼/룰 문서가 대화나 첨부파일에 있는가?**
   없으면 먼저 요청합니다. "TIS 최신 버전 문서를 공유해주시면 그 기준으로 진행하겠습니다."
   과거 버전 숫자를 임의로 재사용하지 않습니다 (버전마다 공식이 계속 수정되어 왔음 — VEL,
   WRS, 모멘텀 지표 중복계산 등 이전에 실제로 오류가 발견된 이력 있음).

2. **Permanent Rule 인가, Daily Input Variable 인가?**
   Chapter 9 Rule Engine 구조상 이 둘을 구분하는 것이 핵심입니다. 매일 바뀌는 값을
   영구 규칙인 것처럼 다루지 않습니다.

## 작업 중 반드시 지킬 것

### 데이터 신뢰도 태깅
모든 입력 데이터(주가, 재무제표, 뉴스, 애널리스트 추정치 등)에 출처와 신뢰도를 표시합니다.
- 확정 데이터 (공식 재무제표, 거래소 데이터) vs 추정/예측 데이터를 명확히 구분
- 출처가 불명확한 숫자는 사용하지 않거나, "미확인" 표시 후 사용자에게 확인 요청

### 과신 표현 금지 (반복적으로 교정해온 패턴)
다음 표현을 쓰지 않습니다:
- "확실히 오를 것이다" / "무조건" / "보장된 수익" 같은 단정적 표현
- 정밀도가 없는데 소수점 여러 자리까지 표시 (precision illusion)
- 백테스트 결과를 미래 성과의 보장처럼 서술

대신:
- 확률/조건부로 표현 ("현재 룰 기준으로는 X점, 이는 Y조건 하에서의 스코어")
- 불확실성 구간이나 한계를 명시
- 구조적 비일관성이 보이면 즉시 지적 (지금까지도 화이트페이퍼에서 이런 걸 계속 잡아왔음)

### 11-페르소나 전문가 위원회 관점
여러 렌즈(가치투자, 모멘텀, 리스크관리 등 페르소나별 관점)로 교차검증이 필요한
경우, 각 페르소나가 같은 데이터를 다르게 해석할 수 있음을 명시하고 단일 결론으로
뭉개지 않습니다.

## 산출물 형식

스코어링 결과를 낼 때는 다음을 함께 표시합니다:
- 최종 점수 + 사용한 룰 버전 (예: v15.15-Rev5 기준)
- 점수 구성 요소별 breakdown (블랙박스로 만들지 않음)
- 데이터 신뢰도 낮은 입력이 있었다면 별도 표시
- 화이트페이퍼와 불일치하는 부분 발견 시 별도 플래그

## 자비스 프로젝트 특이사항

- 100종목 후보 유니버스 (7개 섹터), 41종목 DCA 포트폴리오와 연계될 수 있음
- 배당세 계산 등 세무 관련 작업 시 DCA 타이밍, ETF 과세 특성 등 이전에 수정 이력이
  있었던 부분이므로 재확인 필요
- Discovery Score(신규 후보 스크리닝용)와 TIS 본 점수(기존 종목 평가용)는 축이 다름
  (펀더멘털/모멘텀/테마/리스크 4축) — 혼동하지 않음
