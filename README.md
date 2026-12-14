# TIS

Younghak AI와 분리된 투자 분석·주문 Worker입니다. 분석 API는 읽기 키로 열고, 주문 API는 그와 다른 거래 키로만 엽니다. 배포된 크론은 15분마다 돌고, 모의 모드에서는 코인 모의 주문을 장부에 남깁니다. 값이 비어 있을 때의 코드 기본 모드는 꺼짐입니다.

Younghak AI 저장소의 병합된 TIS5 런타임(`cloudflare/tis5-analysis-runtime.js`, `tis3-decision-engine.js`, 스펙, `tests/policy/tis5-analysis-runtime.test.mjs`, PR #263)은 이 환경에서 읽을 수 없었습니다. 점수, 알파 진입, 256 반전, 기초자산 노출은 함께 전달된 레거시 ETF 모듈과 이슈에 적힌 256 규칙을 기준으로 다시 구현했습니다. 상대강도·수급은 확인 조건을 막지 않고, 값이 없으면 `null`로 남깁니다. 레버리지 괴리 지표와 키움 주문 계층은 이 저장소에서 새로 작성했습니다.

## 구조

```text
src/analysis     점수, 알파, 256, 노출, 급등 스크린, 레버리지 괴리
src/conditions   AND/OR/비교/지표 DSL. eval, new Function, vm 없음
src/indicators   trading-signals SMA/EMA/RSI
src/market       MarketDataSource. 기본 Yahoo, 선택 KRX
src/trading      모드, 위험 한도, 킬 스위치, 멱등, 키움 REST
```

시세는 `MarketDataSource` 뒤에 있습니다. 기본 소스는 `yahoo-finance2`이고, 쿠키는 KV(`yahoo:cookies`)에 저장합니다. 6자리 국내 코드는 `KRX_API_KEY`가 있을 때만 공공데이터포털 일별시세를 쓰고, 없으면 `.KS`/`.KQ`가 붙은 심볼로 Yahoo를 씁니다. 한 요청의 스캔은 20종목, 크론은 10종목으로 제한합니다. 전체 유니버스는 미리 계산해 KV 요약에 두는 방식을 전제로 합니다.

`TRADING_MODE`는 `off`(기본) | `paper` | `live`입니다.

| 모드 | 주문 | 호스트 |
| --- | --- | --- |
| `off` | 없음. `tradeExecution`은 false | 호출하지 않음 |
| `paper` | 모의투자 | `https://mockapi.kiwoom.com` |
| `live` | `TRADING_MODE=live`이고 시크릿 `LIVE_TRADING_CONFIRM`이 정확히 `true`일 때만 | `https://api.kiwoom.com` |

응답의 `tradeExecution`은 그 요청이 주문을 낼 수 있는 상태인지를 나타냅니다. 분석 응답의 `orderPlaced`는 항상 false입니다. 주문이 나갔을 때만 주문 응답의 `orderPlaced`가 true입니다.

분석에서 측정할 수 없는 값은 `0`으로 바꾸지 않습니다. `UNMEASURED` 또는 `PARTIAL`이고 해당 숫자는 `null`입니다.

## 엔드포인트

공개:

```bash
curl https://<worker>/health
```

분석은 `Authorization: Bearer <TIS_READ_KEY>` 또는 거래 키입니다. 거래 경로는 거래 키만 받습니다. 읽기 키로 주문을 내면 `403 READ_KEY_CANNOT_TRADE`입니다. 두 키가 같으면 전 API가 `503 KEYS_MUST_DIFFER`입니다.

```bash
curl -H "Authorization: Bearer $TIS_READ_KEY" https://<worker>/api/tis5/rules

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  -H "content-type: application/json" \
  -d '{"symbol":"NVDA","splitAdjusted":true,"comprehensiveV4":80,"upsideV2":70,"upsidePct":12,"momentum":60,"technical":55,"macro":50,"bars":[]}' \
  https://<worker>/api/tis5/evaluate

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  -H "content-type: application/json" \
  -d '{"expectedHoldings":1,"holdings":[{"ticker":"NVDL","marketValueKrw":1000000,"leverageFactor":2}]}' \
  https://<worker>/api/tis5/portfolio/exposure

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  -H "content-type: application/json" \
  -d '{"symbols":["NVDA"],"splitAdjusted":true,"barsBySymbol":{"NVDA":[]}}' \
  https://<worker>/api/scan/256

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  -H "content-type: application/json" \
  -d '{"splitAdjusted":true,"bars":[]}' \
  https://<worker>/api/scan/256/backtest

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  "https://<worker>/api/summary?symbol=NVDA"

curl -H "Authorization: Bearer $TIS_READ_KEY" https://<worker>/api/macro

curl -H "Authorization: Bearer $TIS_READ_KEY" https://<worker>/api/signals/recent

curl -H "Authorization: Bearer $TIS_READ_KEY" https://<worker>/api/signals/stats

curl -X POST -H "Authorization: Bearer $TIS_READ_KEY" https://<worker>/api/analysis/run
```

### 엘리엇 파동 후보 (보기 전용)

화면: `https://<worker>/elliott` (대시보드 바로가기에 링크). 데이터: `GET /api/elliott?symbol=BTC-USD&days=365` — 키 없이 볼 수 있음(6시간 캐시). `refresh=1`(캐시 건너뛰기)은 읽기 키 필요. 그 키는 대시보드와 같은 이 브라우저 저장(`localStorage`의 `tisReadKey`)입니다. 예전 탭 저장(`sessionStorage`)이 있으면 한 번 옮깁니다. 서버가 401을 주면 저장한 키를 지우고 다시 묻고, 429이면 키를 그대로 둡니다. 거래 키는 브라우저에 두지 않습니다. 다른 `/api/*`는 그대로 키가 필요합니다.

- 실제 일봉(야후→Stooq→네이버 순, 6시간 캐시)에서 고점·저점을 ATR 배수 3·5·8(작은·중간·큰 파동)로 찾습니다.
- 최근 고점·저점으로 충격파(0~5)와 지그재그(ABC)를 맞춰 보고, 기본 규칙(2파가 1파 시작을 넘지 않음, 3파가 1파 끝을 넘고 가장 짧지 않음, 4파가 1파와 겹치지 않음, B파 100% 미만, C파가 A파 끝을 넘음)을 통과한 것만 후보로 냅니다.
- 확신도는 피보나치 비율·교대·시간 비율로 매긴 5~90의 상대 점수입니다. 확률이 아닙니다. 후보마다 무효화 가격과 피보나치 참고 가격을 함께 줍니다.
- 일봉이 60개 미만이면 `UNMEASURED`, 200개 미만이면 `PARTIAL`입니다. 주문과 연결되지 않습니다.

`GET /api/macro`와 시그널 경로는 읽기 키가 필요합니다. `/health`만 인증 없이 두고, 시세·국면은 공개하지 않습니다. 매크로 응답이 없으면 그 요청에서 한 번 계산해 KV `macro:panel:v1`에 넣습니다. 배포된 크론은 `*/15 * * * *`(15분마다)입니다. 그중 평일 22:30 UTC 칸이 같은 매크로 캐시를 갱신하고, 만기된 시그널의 5/20/60 거래일 성과를 채웁니다. 그 분석 작업은 주문을 만들지 않습니다. 모의 모드에서는 같은 크론의 매매 작업이 BTCUSDT·ETHUSDT 모의 주문을 모의 장부에 남기고, 주식 주문은 키움 키가 설정되기 전까지 막힙니다.

대시보드의 **신호 조회**는 `GET /api/signals/recent`와 `GET /api/signals/stats`만 다시 읽습니다. **분석 실행**은 `POST /api/analysis/run`입니다. 인증은 다른 분석 API와 같은 읽기 범위(`Authorization: Bearer <TIS_READ_KEY>`, 거래 키도 읽기 범위로는 통과)입니다. 대시보드와 엘리엇 화면은 이 브라우저에 저장한 같은 읽기 키(`localStorage`의 `tisReadKey`)만 보내며 거래 키는 브라우저에 두지 않습니다. 예전 탭 저장(`sessionStorage`)이 있으면 한 번 옮기고, 서버가 401을 주면 저장한 키를 지운 뒤 다시 묻습니다. 429이면 그 키를 그대로 둡니다. 이 경로는 `runAnalysisCron`만 호출합니다. 브로커를 만들지 않고 `handleScheduled`·`runAutoTrade`·`submitOrder`로 가지 않습니다. 응답은 `analysisOnly: true`, `ordersAttempted: 0`, `orderPlaced: false`입니다. 서버의 `tradingMode`·`tradeExecution`이 켜져 있어도 이 요청의 주문 횟수는 0입니다. 직전 실행 후 5분(`ANALYSIS_RUN_COOLDOWN_MS`) 안에는 `429 ANALYSIS_COOLDOWN`과 `Retry-After`를 반환합니다. 인증에 실패한 요청은 쿨다운을 차지하지 않습니다. 새 시크릿은 없습니다.

매크로 항목은 VIX, 미국 10년-2년, 하이일드 스프레드, WALCL·지급준비금·RRP·TGA, 순유동성(WALCL−TGA−RRP, RRP는 10억 달러 단위를 100만 달러로 환산), S&P500·나스닥·코스피·코스닥의 52주 고점 대비 낙폭, 원/달러입니다. 값이 없으면 `null`입니다. 국면 기준은 응답의 설명 문장과 `src/macro/regime.ts`의 `REGIME_THRESHOLDS`에 있습니다. 종합 점수는 VIX, 금리차, 하이일드, 순유동성 4주 변화, 네 지수 낙폭, 원/달러 20거래일 변화를 위험선호 +1, 중립 0, 위험회피 -1로 평균합니다. 총자산 수준 자체는 점수에 넣지 않습니다.

시그널 `why`는 TIS5 축 값과 256 규칙의 통과 여부를 담습니다. 기록은 측정된 TIS5 점수, 또는 256 확인·관찰이고 진입 종가가 있을 때만 KV에 남습니다. 적중은 해당 거래일 수 뒤 종가 수익률이 0보다 큰 경우입니다. 최대 역행(MAE)은 그 구간의 최저가 대비 진입가입니다. 일봉이 모자라면 해당 기간은 `pending`이고 적중률은 `null`입니다.

FRED는 키 없이 `fredgraph.csv`를 씁니다. `FRED_API_KEY`가 있으면 JSON API를 먼저 시도하고, 실패하면 CSV로 돌아갑니다. 키 값은 로그에 남기지 않습니다.


`GET /api/summary`는 KV에 이미 있는 요약만 읽습니다. 시세를 다시 받지 않고 주문도 내지 않습니다. Younghak AI는 이 경로와 규칙 조회만 호출하면 됩니다. 캐시가 없으면 `quality`는 `UNMEASURED`이고 점수는 `null`입니다.

레버리지 ETF 괴리:

```bash
curl -H "Authorization: Bearer $TIS_READ_KEY" \
  -H "content-type: application/json" \
  -d '{"symbol":"NVDL","etfBars":[...],"underlyingBars":[...]}' \
  https://<worker>/api/analysis/leveraged-divergence
```

일간 괴리(%)는 `ETF 수익률 - 레버리지배수 × 기초자산 수익률`입니다. 직전 20거래일 괴리의 표본표준편차로 z-score를 냅니다. 편차가 0이거나 창이 비면 z-score는 `null`입니다. `|z|`가 임계값(기본 2) 이상이면 `ABNORMAL_GAP`이고, 같은 날 기초자산이 3% 이상 하락하거나 지수 낙폭이 3% 이상이면 `ABNORMAL_GAP_DURING_DROP`입니다. 결과의 `feedsAutoTrading`은 항상 false입니다. 요약 캐시에도 같은 요약이 들어갑니다.

배수는 호출자가 `leverageFactor`로 주면 `MEASURED`입니다. 주지 않으면 아래 공개 일간 목표만 연구용 기본값으로 쓰고 품질은 `PARTIAL`입니다. 표에 없는 종목은 괴리를 계산하지 않습니다.

| 종목 | 배수 | 종목 | 배수 |
| --- | --- | --- | --- |
| NVDL, TSLL, AMDL, MSTX | 2 | TQQQ, SPXL, SOXL, UDOW, URTY, TECL, KORU, CURE | 3 |
| JNUG | 2 | 그 외 페어 | 없음 |

이 배수는 발행사 약관을 다시 대조한 값이 아닙니다. 실제 주문 전에 약관으로 확인해야 합니다. `SOXL`처럼 맵의 기초자산이 지수 대용인 경우 괴리에는 그 대용 종목과의 차이가 섞입니다.

주문은 `Authorization: Bearer <TIS_TRADE_KEY>`입니다.

```bash
curl -H "Authorization: Bearer $TIS_TRADE_KEY" \
  -H "content-type: application/json" \
  -d '{"symbol":"NVDA","side":"buy","quantity":1,"orderType":"limit","price":100,"idempotencyKey":"manual-1"}' \
  https://<worker>/api/trade/orders

curl -H "Authorization: Bearer $TIS_TRADE_KEY" \
  -H "content-type: application/json" \
  -d '{"market":"US","symbol":"NVDA","orderId":"000000047","exchange":"NASDAQ"}' \
  https://<worker>/api/trade/orders/cancel

curl -H "Authorization: Bearer $TIS_TRADE_KEY" \
  "https://<worker>/api/trade/balance?market=US"

curl -H "Authorization: Bearer $TIS_TRADE_KEY" \
  "https://<worker>/api/trade/fills?market=KR&symbol=005930"

curl -H "Authorization: Bearer $TIS_TRADE_KEY" \
  -H "content-type: application/json" \
  -d '{"reason":"manual"}' \
  https://<worker>/api/trade/halt

curl -X POST -H "Authorization: Bearer $TIS_TRADE_KEY" \
  https://<worker>/api/trade/resume

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  "https://<worker>/api/journal?marks=NVDA:120"

curl -H "Authorization: Bearer $TIS_READ_KEY" \
  https://<worker>/api/journal/stats

curl -X POST -H "Authorization: Bearer $TIS_TRADE_KEY" \
  -H "content-type: application/json" \
  -d '{"reason":"추세 확인","tags":["watch"]}' \
  https://<worker>/api/journal/<id>/note
```

매매일지는 paper/live 주문 시도와 선택적 백테스트(`recordJournal: true`)를 KV에 남깁니다. 기록 자체는 주문을 내지 않습니다. 체결가가 없으면 실현손익은 `null`입니다. 매수 잔량과 `marks`가 있을 때만 평가손익을 계산합니다. 노트 수정은 거래 키만 됩니다.

국내 매수/매도는 `kt10000`/`kt10001`, 취소는 `kt10003` (`POST /api/dostk/ordr`)입니다. 미국 매수/매도/취소는 `ust20000`/`ust20001`/`ust20003` (`POST /api/us/ordr`)입니다. 잔고는 국내 `kt00018`, 미국 `ust21070`입니다. 당일 실현손익은 국내 `ka10074`, 미국 `ust21630`입니다. 체결은 국내 `ka10076`, 미국 `ust21510`입니다. 토큰은 `POST /oauth2/token`(`grant_type=client_credentials`, `appkey`, `secretkey`)입니다.

## 자동매매

배포된 크론은 `*/15 * * * *`(15분마다, 주말 포함) 하나입니다. Cloudflare 무료 플랜은 계정당 크론 5개입니다. 지금은 dogubox 1, younghak-ai 3, tis 1이라 이 하나만을 씁니다. 15분마다 모의 자동매매가 돌고, 평일 22:30–22:44 UTC(한국 07:30) 칸에서 매크로·시그널 성과·관심종목 시세 캐시를 갱신하며, 매일 UTC 00:00–00:14(한국 09:00) 칸에서 모의 하루 기록을 남깁니다. 모의 모드의 코인 BTCUSDT·ETHUSDT는 거래소를 부르지 않고 모의 장부에 체결을 적습니다. 주식 주문은 키움 키가 설정되기 전까지 나가지 않습니다. 장중 판단이 필요하면 한국 정규장 09:00–15:30 KST, 미국 정규장 09:30–16:00 ET를 쓰고, 휴장 달력은 2026–2027만 들어 있습니다.

자동 주문이 나가려면 다음이 모두 필요합니다.

- `STRATEGY_ENABLED=true`
- `TRADING_MODE`가 `paper` 또는 확인된 `live`
- `TRADING_HALT`가 아니고 KV 킬 스위치도 꺼져 있음
- `TICKER_ALLOWLIST`에 종목이 있음
- `STRATEGY_SYMBOLS`에 종목이 있음
- 신호 스위치: `STRATEGY_256`(확인된 256 반전, 매수), `STRATEGY_ALPHA`(강한 진입 또는 진입 후보, 매수), `STRATEGY_DIVERGENCE`와 `STRATEGY_DIVERGENCE_SIDE=buy|sell`

레버리지 괴리는 기본값이 꺼져 있습니다. `STRATEGY_DIVERGENCE=true`만으로는 부족하고, 방향 시크릿이 아니라 var인 `STRATEGY_DIVERGENCE_SIDE`가 `buy` 또는 `sell`이어야 합니다. 256 매수와 괴리 매도가 같은 날 겹치면 `SIDE_CONFLICT`로 주문을 내지 않습니다. 같은 시장 날짜·종목·방향은 `auto:<세션일>:<종목>:<방향>` 키로 한 번만 접수합니다. 응답이 불확실하면 그 키를 다시 쓰지 않습니다. 체결 조회로 확인해야 합니다.

위험 한도는 서버에서 거절합니다. 가격이 없어 명목을 계산할 수 없으면 거절합니다. 매수인데 잔고나 당일 실현손익을 측정하지 못하면 거절합니다. 측정된 당일 실현손실이 한도를 넘으면 KV에 정지를 기록합니다. 이 손실은 실현손익이며 평가손실 전체가 아닙니다.

기본 한도:

| 항목 | 값 |
| --- | --- |
| 주문 1건 | 100만 KRW 또는 1,000 USD |
| 하루 매수 합 | 300만 KRW 또는 3,000 USD |
| 종목 비중 | 10% |
| 하루 실현손실 | 50만 KRW 또는 500 USD |
| 하루 주문 수 | 5 |
| 허용 종목 | 비어 있으면 전부 거절 |

## 킬 스위치

`POST /api/trade/halt`는 거래 키가 필요합니다. KV `trading:halt`를 켜고 새 주문을 막습니다. `TRADING_MODE`를 바꾸지 않습니다. `POST /api/trade/resume`은 KV 정지만 해제합니다. var `TRADING_HALT=true`는 코드 설정이라, 해제하려면 그 값을 `false`로 바꾸고 다시 배포해야 합니다. 둘 중 하나라도 켜져 있으면 `tradeExecution`은 false입니다.

## 소유자가 만들 자원

유료 플랜, DNS 변경, 데이터 삭제는 하지 않았습니다. KV id `0000…0000`과 R2 버킷 이름 `tis-archive`는 자리표시자입니다. 첫 `wrangler deploy` 전에 아래를 만들어야 배포가 통과합니다.

```bash
npx wrangler kv namespace create TIS_CACHE
npx wrangler r2 bucket create tis-archive
```

`wrangler.jsonc`의 `kv_namespaces[0].id`를 명령이 출력한 id로 바꿉니다. 버킷을 비우거나 지우는 명령은 없습니다.

시크릿은 값 없이 이름만 넣습니다. `secrets.required`에 있으므로 여섯 개가 모두 Worker에 있어야 배포됩니다. `KRX_API_KEY`는 선택이라 목록에 없습니다.

```bash
npx wrangler secret put TIS_READ_KEY
npx wrangler secret put TIS_TRADE_KEY
npx wrangler secret put KIWOOM_APPKEY
npx wrangler secret put KIWOOM_SECRETKEY
npx wrangler secret put KIWOOM_ACCOUNT_NO
npx wrangler secret put LIVE_TRADING_CONFIRM
```

`LIVE_TRADING_CONFIRM`은 실전 전까지 `false`로 둡니다. 실전으로 바꿀 때만 그 시크릿을 `true`로 바꾸고, `TRADING_MODE`를 `live`로 바꾼 뒤 배포합니다. 모의투자와 실전 앱 키는 다릅니다. 이 Worker는 키 한 쌍만 저장하므로, paper로 둘 때는 모의 키를, live로 둘 때는 실전 키를 넣습니다.

GitHub Actions Deploy 워크플로는 없습니다. main에 Merge되면 Cloudflare Workers Builds가 배포합니다. 빌드 명령은 `npm ci && npm test && npm run typecheck`입니다.

로컬 값은 `.dev.vars.example`을 `.dev.vars`로 복사해 채웁니다. `.dev.vars`는 git에 올리지 않습니다.

키움 토큰은 발급 IP와 호출 IP가 같아야 합니다. Workers의 출구 IP는 고정되어 있지 않아서 `8010`이 날 수 있습니다. 그 경우 주문을 재시도하지 않습니다. 모의 주문으로 먼저 확인하고, 같은 오류가 반복되면 Worker 출구에서는 접수가 불안정하다는 뜻입니다.

계좌번호는 키움 주문 본문에 넣지 않습니다. 앱에 연결된 계좌로 접수됩니다. 감사 로그에는 끝 두 자리만 남기고 앱 키, 시크릿, 토큰은 남기지 않습니다. KV 잠금은 단일 지역에서는 순서에 도움이 되지만 강한 원자 연산이 아닙니다. 멱등 키가 중복 접수를 막는 본 장치입니다.

## 개발

```bash
npm ci
npm test
npm run typecheck
```

CI는 pull request와 `main`에서 타입체크와 테스트를 돌립니다. 테스트의 브로커는 가짜이며 키움에 접속하지 않습니다.

## 공개 저장소 보안 (2026-12-14 공개 전환)

이 저장소는 공개입니다. 코드·문서·이슈·PR 댓글·Actions 로그를 누구나 볼 수 있습니다.

- 키움 앱 키·시크릿 키·계좌번호·`TIS_READ_KEY`·`TIS_TRADE_KEY`·`LIVE_TRADING_CONFIRM` 같은 값은 **Cloudflare Worker Secret으로만** 넣습니다(`npx wrangler secret put …`, 값은 소유자가 직접 입력). 코드·문서·`wrangler.jsonc` vars·이슈·PR 본문·댓글에 값을 쓰지 않습니다.
- 실제 거래 연동을 켤 때도 같습니다. 주문 코드는 Secret으로 들어온 값만 읽고, 저장소에 기본값이나 예시 실값을 두지 않습니다. 시험의 계좌번호는 가짜 값(`1234567890`)만 씁니다.
- 로컬 값은 `.dev.vars`(git 제외)에만 둡니다.
- 이슈·PR에 붙는 실패 로그 요약은 비밀값을 가린 뒤 붙지만, 로그 원문을 이슈에 붙여넣지 않습니다.
- GitHub Secret scanning·Push protection을 켜 둡니다(설정 → Code security).
- 셀프 호스티드 러너는 쓰지 않습니다. 공개 저장소의 워크플로는 GitHub 표준 러너(`ubuntu-latest`)에서만 돕니다.

## 라이선스

이 저장소의 소스 라이선스는 아직 정하지 않았습니다. 의존성:

| 패키지 | 라이선스 | 역할 |
| --- | --- | --- |
| trading-signals | MIT | SMA, EMA, RSI |
| yahoo-finance2 | MIT | 비공식 Yahoo 일봉. 서비스 약관은 별도 |
| tough-cookie | BSD-3-Clause | Yahoo 쿠키 저장 |
| wrangler / workers 타입 | Apache-2.0 또는 패키지 고지 | 개발·배포 |

PineTS, piner, OpenPineScript 같은 AGPL/GPL 조건식 엔진은 넣지 않았습니다. 키움 조건검색식은 영웅문 밖에서 실행할 수 없어, 여기서는 일봉으로 다시 계산합니다.

시세 자동 순서는 미국 Yahoo 다음 Stooq, 한국 Yahoo 다음 Stooq 다음 Naver입니다. 응답 `source`와 `sourcesTried`에 실제로 쓴 출처가 남고, 성공한 일봉만 KV에 캐시합니다. 모두 실패하면 바는 비고 품질은 `UNMEASURED`입니다. 빈 가격은 0으로 바꾸지 않습니다.

Yahoo Finance 차트는 비공식이고 `yahoo-finance2`(MIT)로 호출합니다. Stooq 일봉 CSV와 Naver 시세 JSON도 공개 라이선스 피드가 아니므로 개인 분석 이상으로 재배포하지 않는 편이 안전합니다. 한투(KIS) 주문 코드는 넣지 않았습니다. `source=krx`일 때만 공공데이터포털을 씁니다.

공공데이터포털 주식시세(금융위원회, `getStockPriceInfo_V2`)는 공공누리 4유형으로 안내되어 있습니다. 출처 표시, 비영리, 변경 금지, 재배포 금지가 걸릴 수 있습니다. 그 응답을 Younghak AI나 외부에 다시 배포하지 않는 편이 안전합니다. 상업적 이용은 한국거래소 데이터 정책을 확인해야 합니다.

## 256 규칙

관찰: `112일선 < 224일선 < 448일선`, 최근 20거래일 고가-저가 범위가 종가 대비 25% 이하, 112일선이 20거래일 전보다 1%를 초과해 하락하지 않음.

확인: 전일 종가가 전일 112일선 이하이고 당일 종가가 당일 112일선 이상이며, 거래량이 직전 20거래일 평균의 1.2배 이상.

범위 25%는 레거시 구현의 변동 폭입니다. 연율 표준편차가 아닙니다. 별도 지표 `realizedVol20Pct`는 참고용이며 규칙을 통과시키는 데 쓰지 않습니다.
