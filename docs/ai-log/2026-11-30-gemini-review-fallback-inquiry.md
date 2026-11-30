# Gemini Review Fallback 적용 요청 관련 안내

이슈 #44 요청은 `.github/workflows/gemini-review.yml` 및 `.github/scripts/gemini_review.py` 수정을 포함하고 있습니다.

그러나 TIS `/gemini-pr` 작업 규칙에 따라 다음 사항이 제한됩니다:
- `.github/` 디렉터리 내 워크플로 및 스크립트는 자동화 도구(`/gemini-pr`)로 변경할 수 없으며 수정 시 자동 거절됩니다.

따라서 해당 워크플로 수정 건은 저장소 소유자가 직접 작업을 진행하시거나 별도 안내를 주시기 바랍니다.
