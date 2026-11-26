# 2026-11-26 Claude — 실주문 경로 소유자 승인 검사(Owner gate)

- owner: claude
- 요청: 소유자 — src/trading 변경은 자동 Merge에서 빼고 소유자 승인을 기다리게.
- 바꾼 것: `.github/workflows/owner-gate.yml`(PR 검사), AGENTS.md·GEMINI.md 규칙, docs/learning/rules.jsonl.
- 대상: `src/trading/**`, `wrangler.jsonc`, `test/trading*`·`test/crypto-paper*`, 이 검사 파일, 바뀐 줄에 주문·위험 한도·키·스위치 이름이 나오는 소스 파일. 그 밖의 시험 파일은 줄 검사 제외.
- 통과: 소유자가 `owner-approved` 라벨을 달면 통과. 라벨이 바뀌면 다시 돈다.
- 한계(정직하게): GitHub 무료 비공개 저장소라 main 보호 규칙이 없고, AI도 소유자 계정 토큰을 쓴다. 검사는 빨간불을 띄울 뿐 API Merge를 기계로 막지 못한다. AI 규칙(Claude·Gemini·중계 워커)으로 지킨다. 완전히 막으려면 AI 전용 별도 GitHub 계정 + 유료 브랜치 보호가 필요(소유자 결정).
- 시험: 이 PR의 Owner gate가 자기 파일 때문에 실패해야 정상(스스로 승인 대상). #34(분석·크론)는 통과해야 함.
