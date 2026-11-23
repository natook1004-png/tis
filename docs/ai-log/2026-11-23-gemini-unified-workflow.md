owner: gemini

- 요청: dogubox·tis·younghak-ai 전체에 `/gemini-draft`·`/gemini-review`·`/gemini-check`와 `AGENTS.md`/`GEMINI.md`/`LEARNED_RULES.md`/`rules.jsonl` 선행 읽기를 통합 적용하는 PR 요청.
- 바꾼 것: `.github/workflows/gemini-unified.yml`, `.github/scripts/gemini_unified_task.py`, `docs/ai-log/2026-11-23-gemini-unified-workflow.md` 추가.
- 시험: 안 함 (PR 생성 후 실제 이슈·PR 댓글에서 `/gemini-draft`·`/gemini-review`·`/gemini-check` 동작 확인 필요).
- 남은 일·위험: 기존 `.github/workflows/gemini.yml` 및 `gemini-review.yml`과의 중복 실행 여부를 확인해 구 워크플로 정리 필요.
