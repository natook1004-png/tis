# 이슈 #49 무료 AI 3단 Fallback 연결 요청 관련 기록

## 요청 요약
- `.github/workflows/gemini-review.yml` 및 리뷰 스크립트에 무료 AI 3단 Fallback (Google 다중 모델 -> Groq API -> Cloudflare Workers AI) 적용 요청

## 작업 제약 사유
- TIS AI 작업 규칙(`AGENTS.md` 0절 및 `/gemini-pr` 제약 조건)에 따라 `.github/` 디렉터리 내 워크플로 및 스크립트 파일은 AI 도구에 의한 수정이 금지(자동 거절)되어 있습니다.

## 조치 필요 사항
- `.github/workflows/gemini-review.yml` 및 `.github/scripts/gemini_review.py` 수정은 저장소 소유자(Owner)가 직접 수동으로 변경 및 Commit/PR을 진행해주셔야 합니다.
