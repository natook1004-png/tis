# TIS AI 2단 Fallback 적용 요청 관련 검토 기록 (2026-11-30)

## 1. 요청 내용
- Google AI Studio 다중 무료 모델 (`gemini-flash-latest` -> `gemini-2.5-flash-lite` -> `gemini-2.0-flash`) 1순위 시도
- Cloudflare Workers AI (무료 Neurons 범위) 2순위 Fallback
- `.github/` 워크플로/스크립트 수정 요청

## 2. 제약 사항 및 거절 사유
- **AGENTS.md 및 GEMINI.md `/gemini-pr` 규칙**: `.github/`, `wrangler.jsonc`, 비밀값, 키 파일 변경은 자동 거절 대상이며 AI가 커밋/PR 생성을 수행하지 않습니다.
- 따라서 `.github/` 내 Actions 워크플로 수정 작업은 완료할 수 없으며, 소유자가 직접 수정해야 합니다.

## 3. 질문 및 확인 요청 사항 (소유자 결정 필요)
1. **Cloudflare Workers AI 연동 위치**: GitHub Actions 스크립트가 아닌 Worker 내부(`src/analysis` 또는 읽기 API 서비스)에서 Workers AI 바인딩(`env.AI`)을 사용하는 fallback 로직 구현을 원하시는지 확인이 필요합니다.
2. **GitHub Actions 스크립트 수정**: `.github/workflows/` 관련 작업은 보안 규칙에 따라 소유자께서 직접 워크플로 파일에 Gemini 모델 다중 순회 및 Workers AI 호출 스크립트를 추가해주셔야 합니다.
