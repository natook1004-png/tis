# 2026-11-26 /gemini-pr 연결 (owner: claude, 원안 gemini)

- younghak-ai PR #313과 같은 파일(gemini_pr_apply.py·gemini_unified_task.py·gemini-unified.yml·시험·PR 검사 워크플로)을 적용.
- younghak-ai에서 실제 실행 확인: 이슈 #314 댓글 → PR #315 자동 생성(owner: gemini, 파일 1개).
- tis 추가: 바뀐 줄에 owner-gate 단어(submitOrder·RISK_MAX_*·KIWOOM_* 등)가 있으면 거절(GITHUB_TOKEN PR에는 owner-gate가 안 돌기 때문).
- 시험: python3 test/gemini_pr_apply.test.py OK
