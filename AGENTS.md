# TIS 작업 규칙 — 모든 AI 코딩 도구 공통 (Claude·Gemini·Grok·Cursor 등)

이 저장소는 투자 분석과 **실제 증권 주문(키움 REST)** 코드를 함께 가진 운영 Worker `tis`의 원본입니다. main에 Merge되면 Cloudflare Workers Builds가 배포합니다(빌드 명령 `npm ci && npm test && npm run typecheck` 통과 시에만). GitHub Actions Deploy 워크플로는 2026-11-28에 삭제했습니다. 사용자(소유자)가 최종 결정권자입니다.

## 0. 절대 하지 않음 (AI 공통)
1. **주문하지 않습니다.** `/api/trade/*`(주문·취소·잔고·체결·정지 해제)를 호출하거나, 호출하는 스크립트·크론·워크플로를 만들지 않습니다. 시험은 모의 브로커와 가짜 응답으로만 합니다.
2. **주문을 켜는 값을 바꾸지 않습니다.** `TRADING_MODE`, `LIVE_TRADING_CONFIRM`, `STRATEGY_ENABLED`, `STRATEGY_*` 신호 스위치, `TICKER_ALLOWLIST`, `STRATEGY_SYMBOLS`, 킬 스위치(`trading:halt`)는 소유자만 바꿉니다. 코드 기본값도 "꺼짐/off/빈 목록"을 유지합니다.
3. **위험 한도를 넓히지 않습니다.** 주문 1건·하루 매수 합·종목 비중·하루 실현손실·하루 주문 수 기본값을 올리거나 검사를 우회하는 변경은 소유자 결정 없이 하지 않습니다.
4. **키를 다루지 않습니다.** `TIS_READ_KEY`·`TIS_TRADE_KEY`·키움 앱키·`KRX_API_KEY` 등 비밀값을 만들거나 넣거나 출력·기록하지 않습니다. 읽기 키와 거래 키는 반드시 달라야 합니다(같으면 503 유지).
5. 결제·송금·유료 플랜·DNS·데이터 삭제를 하지 않습니다.

## 1. AI가 해도 되는 일
- 분석 코드(`src/analysis`, `src/conditions`, `src/indicators`, `src/market`)의 수정·시험·문서
- 보기 전용 화면(`src/dashboard.ts`)과 읽기 API(`/api/tis5/*`, `/api/scan/*`, `/api/summary`, `/api/analysis/*`)
- 주문 계층(`src/trading`)은 **안전을 더하는 변경만**(검사 추가, 거절 강화, 시험 추가). 주문이 더 쉽게 나가게 하는 변경은 소유자 결정 사안입니다.

## 2. 분석 원칙 (TIS 화이트페이퍼 기준)
- 측정 못 한 값은 `UNMEASURED`/`PARTIAL`이고 숫자는 `null`. **0으로 바꾸지 않습니다.**
- 레버리지 상품의 신호는 기초자산에서 냅니다. 래퍼 가격은 Portfolio Fit·위험 단계에서만 씁니다.
- 점수(Quality / Inflection / F-Score / Alpha Entry / 256 Reversal / Portfolio Fit)는 하나로 합치지 않습니다.
- 채점 공식·가중치는 소유자 화이트페이퍼(현재 v15.15-Rev5)가 기준입니다. 추측으로 채우지 않습니다.
- "확실히 오른다" 같은 단정·과신 표현을 쓰지 않습니다. 결과는 매수·매도 권유가 아니라 참고 자료입니다.

## 3. 작업 방식
- main에 직접 커밋하지 않습니다. 작업 브랜치 → PR(첫 줄 `owner: <도구 이름>`) → 시험 통과 → Merge. Merge는 Claude 또는 Gemini(소유자 결정 2026-11-23). 단 주문 코드·위험 한도·키·스위치 설정 변경은 소유자만 Merge합니다(0절).
- **Owner gate 검사(2026-11-26)**: PR에 `Owner gate` 검사가 실패·대기면 어떤 AI도 Merge하지 않습니다. 대상 = `src/trading/**`, `wrangler.jsonc`, 주문 안전 시험(`test/trading*`·`test/crypto-paper*`), 이 검사 파일, 그리고 바뀐 줄에 주문·위험 한도·키·스위치 이름(submitOrder·placeOrder·armedBroker·TRADING_MODE·RISK_MAX_*·KIWOOM_* 등)이 나오는 파일. 통과는 소유자가 `owner-approved` 라벨을 달 때뿐이며, **AI는 이 라벨을 달거나 떼지 않습니다**(AI도 소유자 계정 권한을 써서 기계로 구분할 수 없으므로 규칙으로 지킴).
- PR 전에 `npm run typecheck`와 `npm test`를 통과시킵니다.
- 투자 분석 로직과 주문 계층 변경은 **Gemini 독립 검토 대상**입니다(소유자 지침 4절). 검토 전에는 PR 본문에 "독립 검토 대기"로 적습니다. Gemini 검토는 PR에 `/gemini-review` 댓글을 달면 GitHub Actions가 무료 사용량으로 돌려 결과를 댓글로 남깁니다(`src/trading`·배포 설정·`legacy/`는 보내지 않음).
- 자료 위치(Drive): `Younghak_AI/00_PRODUCTION/JARVIS_FINANCE_TIS` (01 현재 기준 · 02 증거 · 04 보고서 · 05 인계). 영학AI 저장소에서 옮겨 온 예전 자료는 `legacy/younghak-ai/`.

- 공통 오픈소스 도구(REA·Crawl4AI·Stagehand·Browser Use·OpenHands)는 `docs/OPEN_SOURCE_TOOLS.md` 기준을 따릅니다(어디서 돌리나·무료 모델만·경쟁 사이트는 공개 동작만 보고 코드·문구 복사 금지·OpenHands 보류). TIS에서는 0절이 우선입니다(어떤 도구로도 주문·키·한도를 건드리지 않음).

## 4. 기록
PR 본문에 날짜·도구·한 일·시험 결과·위험·되돌리는 법을 적습니다. 비밀값·계좌번호·실제 잔고는 적지 않습니다.

## 큰 파일 규칙 (공통, 2026-12-11)
- 90 KB(90,000 B) 넘는 파일에는 새 기능을 덧붙이지 않습니다. 새 기능·함수·상수는 새 모듈(`src/<영역>/<기능>.ts`)에 만들고 큰 파일에는 import와 호출만 넣습니다.
- `/gemini-pr` 계획이 90 KB 넘는 파일을 더 키우면 PR을 만들지 않습니다(`.github/scripts/large_file_guard.py`, 세 저장소 같은 사본 — 원본 younghak-ai).
- 저장소 시험 `test/large-files.test.ts`이 모든 PR에서 크기를 잽니다. 90 KB를 넘는 파일, 이미 큰 파일은 `large-files.json` 상한(caps)을 넘으면 실패합니다. 상한은 이유 없이 올리지 않습니다.
- 큰 파일 분리(모듈 나누기)는 Claude 담당입니다. 분리 전후 빌드·시험 결과가 같아야 합니다. 영학AI 큰 파일 신호도 Gemini가 아니라 Claude 업무로 갑니다.
