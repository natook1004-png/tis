# 2026-11-26 Claude — P0~P2 분석 모듈 이관 + 매일 모의투자 기록

- owner: claude (분석 함수 원작성 gemini, 드라이브 tis_all_features_bundle.zip)
- 요청: 소유자 — 묶음의 P0~P2 모듈을 src/analysis에, 모의투자 신호·손익을 매일 자동 축적.

## 바꾼 것
- `src/analysis/screener.ts` (P0-1 F-Score+RSI 후보 순위), `paper-performance.ts` (P0-2 승률·손익비·MDD), `position-risk.ts` (P0-3 수량·청산 여유), `market-health.ts` (P1-1 장 상태·일봉 점검, P1-2 하루 요약, P2 실적·공시 경고). 모두 계산만 하고 `orderPlaced: false`.
- 묶음 대비 고친 점: F-Score 0~9 정수 검사, RSI 없음 제외 유지, side는 LONG/SHORT만(묶음은 아무 값이면 SHORT로 계산), riskPct 100 초과·유지증거금률 이상값 거절, 손절가가 청산가 밖이면 경고, 증거금>자금 경고, 일봉 형식을 저장소 Bar(date, open null 허용)에 맞춤, 일정 경고 정렬.
- `src/jobs/paper-daily.ts`: 매일 UTC 00:00 칸(한국 09:00)에 전날(UTC) 기록 1줄을 KV `paper:daily:v1:<날짜>`에 저장(400일). 코인 모의 장부(`paper:crypto:book:v1`)는 읽기만, 관찰 종목 일봉 지표(RSI·20일선 이격·전일 수익률), 매매 일지 그날 건수(intent·filled·blocked…), 누적 모의 청산 성과, 경고. 이미 있으면 건너뜀.
- `src/jobs/schedule.ts` + `src/index.ts`: 크론은 그대로 `*/15 * * * *` 하나(무료 요금제 5개 한도). 그 안에서
  - trade: 기존 모의매매(handleScheduled) 그대로 매번
  - analysis: 평일 UTC 22:30 칸 = 한국 07:30 — **11-22 c5f9480 이후 멈춰 있던 분석 크론 복구**
  - paper-daily: 매일 UTC 00:00 칸
  - 일마다 따로 실패를 잡아 하나가 실패해도 모의매매는 돈다.
- `src/server.ts`: `GET /api/paper/daily?limit=30` (읽기 키 필요, 매매 일지와 같음).
- `src/trading/`, `wrangler.jsonc`, 위험 한도·키·스위치는 건드리지 않음.

## 시험
- `npm test` 99개 통과(기존 70 + 새 29), `npm run typecheck` 통과.
- 실제 코인 모의 브로커로 매수·매도 → 다음 날 기록: 실현손익 0.1, 체결 2, 보유 시가평가, 일지 filled 2·blocked 1, 중복 실행 건너뜀, 장부 없음 → UNMEASURED, 일봉 실패 → 경고만.

## 남은 일
- 운영 반영 후 첫 기록은 다음 UTC 00:00(한국 09:00). 그 뒤 `/api/paper/daily`로 확인.
- 실적·공시 일정 자료원은 아직 없음(evaluateEventRisk는 일정이 들어오면 동작).
