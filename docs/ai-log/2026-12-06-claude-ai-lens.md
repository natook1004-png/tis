# 2026-12-06 · claude · AI 렌즈(코인 4시간봉 LONG/SHORT 점수·판단·과거 검증)

owner: claude · 요청: 사장님 "구축 시작"(TradingView+Claude 트레이딩 환경을 PC 없이 TIS로)

## 한 일
- TradingView 지표 "AI Agent Lens"(MIT, roan-maverick)의 계산을 서버(TypeScript)로 옮김 — TradingView 앱·PC 없이 공개 시세로 동작
  - `src/analysis/lens/series.ts`: Pine 방식 EMA·RMA·RSI·ATR·MACD·DMI/ADX·percentrank·pivot
  - `src/analysis/lens/engine.ts`: 국면, LONG/SHORT 점수(5요인×20점), 셋업(문턱 70 새로 넘을 때), 진입·손절(1.5ATR)·목표(1.5R/3R)·추적(손절 먼저)
  - 상위 시간대: 원본은 4시간 차트에 4시간 HTF라 항상 중립(N/A)이었음 → 4시간봉을 UTC 하루로 묶은 "전날까지의 일봉 EMA50" 바이어스로 바꿈(미래 정보 없음)
  - `src/analysis/lens/decide.ts`: AGENT_PROMPT의 판단 규칙을 규칙으로 옮김(LLM 호출 없음, 비용 0) — LONG/SHORT/WAIT/SKIP, 이유·우려·빠진 조건
  - `src/analysis/lens/backtest.ts`: 과거 봉 리플레이, 두 관리 방식(목표2·손절 전량 / 목표1 절반 익절 후 본전 손절), 수수료 0.05%×2 차감 R
- 시세: `src/market/crypto-bars.ts` Binance 공개 미러 → Bybit 공개 → 실패 시 UNMEASURED, 진행 중 봉 제외
- API(키 없이, 엘리엇과 같은 공개 시세 분석): `GET /api/lens`, `GET /api/lens/backtest`; 모의 기록 목록 `GET /api/lens/signals`(읽기 키)
- 화면: `GET /lens`(휴대폰용)
- 크론: 기존 `*/15` 하나 안에서 UTC 0·4·8·12·16·20시 15분 칸에 새 셋업 판단을 모의 기록(KV `lens:signals:v1`, 중복 방지). 크론 설정 파일은 안 바꿈
- 주문·주문 설정·위험 한도·키는 건드리지 않음(`src/trading`, `wrangler.jsonc` 변경 없음)

## 시험
- `npx vitest run` 15파일 141개 통과(새 test/lens.test.ts 15개: Pine 방식 지표 값, 요인 합=점수, 셋업 조건·리스크 맵, 리페인팅 없음, HIGH_VOL SKIP, 수수료 차감, 시세 대체 경로, 캐시·중복 기록, 크론 칸)
- `npx tsc --noEmit` 통과
- 기존 시험 1줄 변경: 00:15 UTC 칸에 "lens" 작업이 추가됨(paper-daily.test.ts)
- 실제 시세 백테스트는 이 작업 환경에서 거래소 접속이 막혀 못 돌림 → 배포 뒤 `/api/lens/backtest`로 확인 예정(UNMEASURED)

## 위험·남은 일
- TradingView 화면 점수와 1:1 일치는 실제 시세로 대조해야 함(피벗 동점 처리 등 미세 차이 가능)
- 거래소 공개 API가 Cloudflare에서 막히면 UNMEASURED로 표시됨(주문과 무관)
- 독립 검토 대기(투자 분석 로직 → Gemini `/gemini-review`)

## 되돌리기
- 이 PR을 revert하면 됨(새 파일 위주, 기존 동작 변경은 크론 칸에 lens 작업 추가 1곳)

## 추가(같은 날) — 배포 뒤 시세 출처 막힘 대응
- 배포 확인(#57, d3f4d30): `/api/lens` 응답에서 Binance·Bybit 모두 HTTP 403(Cloudflare에서 차단) → 세 종목 UNMEASURED
- 대응: OKX(4Hutc) → Kraken(최근 720봉) → 야후 1시간봉을 UTC 4시간·일봉으로 묶기(야후 일봉은 TIS가 이미 Cloudflare에서 쓰는 출처) 순서로 대체 출처 추가, 출처마다 8초 제한
- 시험 144개 통과, tsc 통과

## 추가(같은 날) — AI 판단 단계·원본 모드·포지션 크기
- 원본 AGENT_PROMPT(MIT) 그대로 무료 AI가 패킷을 읽고 LONG/SHORT/WAIT/SKIP 판단: Gemini 무료 키(GEMINI_API_KEY 있으면) → Cloudflare Workers AI(바인딩 AI, 무료 한도). 둘 다 실패하면 규칙 판단만
- 패킷: 원본 PACKET_SCHEMA 형식(최근 5봉·캔들 해부·모양·전날 고저·구조·점수·추적)
- `GET /api/lens/compare?symbol&mode=original|tis&from&to`(읽기 키): 같은 셋업에서 규칙 vs AI가 고른 거래를 같은 방식으로 모의 계산. AI 답은 KV에 60일 캐시, 한 번에 40번까지만 물음
- 원본 모드: 상위 시간대 중립(원본 4h 차트 기본과 같음)
- 판단에 포지션 크기(계좌 1,000달러·위험 1%) 추가
- wrangler.jsonc에 Workers AI 바인딩 1줄 추가 → Owner gate 대상(사장님 owner-approved 라벨 필요)
- 시험 152개 통과, tsc 통과
