# 2026-11-30 · 무료 AI 3단 Fallback (Gemini 검토 워크플로)

owner: claude · 요청: 사장님 "[클로드 작업 요청] 3개 저장소 무료 AI 3단 Fallback 직접 적용"(15:53)

## 바꾼 것
- 새 `.github/scripts/free_ai.py`: 1순위 Google AI Studio(GEMINI_MODEL 기본 gemini-flash-latest → gemini-2.5-flash-lite → gemini-2.0-flash) → 2순위 Groq(GROQ_API_KEY, 기본 llama-3.3-70b-versatile) → 3순위 Cloudflare Workers AI(CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN, @cf/meta/llama-3.3-70b-instruct-fp8-fast)
- `.github/scripts/gemini_review.py`: 모델 반복을 free_ai.review_chain 으로, 댓글 맨 위에 **사용한 무료 모델** 표시, Gemini 키가 없어도 대체 키가 있으면 검토
- `.github/workflows/gemini-review.yml`: GROQ_API_KEY·CLOUDFLARE_ACCOUNT_ID·CLOUDFLARE_AI_TOKEN 비밀값과 GROQ_MODEL 변수 전달
- `tests/free_ai.test.py`: 순서·401 건너뛰기·키 없음·전부 실패 시험

## 지킨 것
- 유료 전환 없음: 무료 등급 키만 쓰고, 한도(429)면 다음 단계로 넘어가 끝까지 실패하면 멈춘다
- 키 값은 헤더로만 보내고 출력하지 않음. 오류 글은 기존 redact 로 가림(있는 저장소)
- EXCLUDE_PATHS(tis 는 src/trading/ 등)에 걸린 파일은 어느 AI 로도 보내지 않음 — 기존 diff 거르기 뒤에 같은 프롬프트를 씀
- 2·3순위는 무료 입력 한도 때문에 프롬프트 앞부분(2.4만·2만 자)만 보내고 잘렸다고 알림
- Groq 기본 모델은 OpenAI 계열(gpt-oss)이 아닌 llama-3.3-70b-versatile: 2026-11-02 "GPT·OpenAI 전부 제외" 결정과 맞춤. 바꾸려면 저장소 변수 GROQ_MODEL

## 영학AI 추가 항목
- `hq/wrangler.jsonc` 에 `"ai": { "binding": "AI" }` 가 이미 있음(블로그 초안 Workers AI 대체에 사용 중) → 변경 없음

## 시험
- tests/free_ai.test.py 통과, 기존 검토 시험(dogubox gemini_review_exit) 통과, 영학AI npm run check·secret-boundary·ci-cost 통과, tis typecheck 통과
