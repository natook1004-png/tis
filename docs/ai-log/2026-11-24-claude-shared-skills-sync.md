# 2026-11-24 Claude — 공통 스킬 복사 (PR #21 대체)

- owner: claude
- 요청: #21(11-22, 당시 main 문법 오류로 시험 실패·충돌)을 닫고 최신 main 기준으로 다시 올림.
- 바꾼 것: younghak-ai `scripts/sync-skills.sh`로 `.claude/skills/`에 공통 스킬 15종 + INDEX.md·SOURCES.md 복사. 이미 있던 4종(tis·mexc·신호·wrangler)은 내용 그대로라 변경 없음, 새로 11종 추가. 코드 변경 없음.
- 시험: `npm test` 70개 통과, `npm run typecheck` 통과, 비밀값 패턴 0건.
- 남은 일: 없음. 스킬 원본은 younghak-ai `skills/`이고 다음 복사도 같은 스크립트로 한다.
