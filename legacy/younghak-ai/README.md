# 영학AI에서 옮겨온 TIS 원본 (보관)

영학AI 저장소(natook1004-png/younghak-ai)에 있던 TIS 코드·시험·스펙·관측 기록 원본입니다.
TIS 작업의 기준 저장소는 이제 이 저장소(tis)입니다.

- 가져온 곳: younghak-ai main `35b1427a0fc044eb7719e5c1912bdfb9db2eb545` (2026-11-13)
- 바꾼 것: 없음(그대로 복사). 폴더 구조도 원래와 같아서 시험을 그대로 돌릴 수 있습니다.
- 이 폴더는 배포·`npm test`·타입 검사에 들어가지 않습니다(`src/`, `test/` 밖).

## 영학AI 쪽 상태

예전 Jarvis 서버(`cloudflare/jarvis-worker.js`, 지금 운영 안 함)가 TIS 엔진을 직접 불러오므로,
영학AI에는 엔진 4개와 시험 4개를 **연결 유지용으로 남겨 둡니다**. 스펙 문서와 관측 기록(outputs)은 영학AI에서 빼고 여기에만 둡니다.
TIS를 고칠 때는 이 저장소(`src/`)를 고칩니다. 영학AI 쪽 엔진 사본은 예전 서버를 다시 켤 때만 맞춥니다.

## 시험

```bash
node legacy/younghak-ai/tests/policy/tis5-analysis-runtime.test.mjs
node legacy/younghak-ai/tests/policy/tis3-decision-engine.test.mjs
node legacy/younghak-ai/tests/policy/tis3-inflection-engine.test.mjs
node legacy/younghak-ai/tests/policy/tis3-alpaca-price-flow-provider.test.mjs
```

2026-11-13 4개 모두 통과.

## 파일과 SHA-256(앞 12자, 원본과 같음)

| 해시 | 파일 |
| --- | --- |
| 9041fdb11586 | cloudflare/tis3-decision-engine.js |
| 3dfe0512c3e2 | cloudflare/tis3-alpaca-price-flow-provider.js |
| cfad0b7feaa5 | cloudflare/tis5-analysis-runtime.js |
| 7f7c5392af83 | cloudflare/inflection-engine.js |
| d2f2b6fcbd78 | tests/policy/tis3-decision-engine.test.mjs |
| dffaab1eaa22 | tests/policy/tis3-alpaca-price-flow-provider.test.mjs |
| 6d781f56a70a | tests/policy/tis3-inflection-engine.test.mjs |
| 3f75770df0e6 | tests/policy/tis5-analysis-runtime.test.mjs |
| bb661e1babdf | docs/investment/TIS5_AUTO_SCORE_UNDERLYING_256_V0_1.md |
| f7b9a36a453f | outputs/tis3-iex-connection-2026-10-10.json |
| aa63a68839ea | outputs/tis3-indicative-options-connection-2026-10-10.json |
| d61b1174ffbb | outputs/tis3-price-flow-provider-connection-2026-10-09.json |
| ec1f886ded11 | outputs/tis4-alpaca-provider-observation-2026-10-11.json |

## 남은 일

- `src/analysis`(다시 만든 점수 규칙)와 여기 `tis5-analysis-runtime.js`·`tis3-decision-engine.js`의 점수가 같은지 대조
