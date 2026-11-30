# .github 경로 수정 제한 안내 (이슈 #42 관련)

## 요청 내용
- `.github/workflows/gemini-review.yml` 및 리뷰 스크립트에 Gemini Review 429 한도 초과 시 무료 모델 다중 Fallback 및 GitHub Models 대체 검토 기능 추가 요청

## 작업 결과 및 이유
- **작업 제한**: TIS 규칙(`/gemini-pr` 규칙)에 의거하여 `.github/`, wrangler 설정, 비밀값, 키 파일은 AI가 직접 수정할 수 없으며 수정 시 자동 거절됩니다.
- **조치 사항**: 이에 따라 요청받은 `.github/` 파일 수정 작업은 진행하지 않으며, 소유자 직접 변경 필요 사항으로 안내 로그를 기록합니다.

## 소유자 직접 조치 권장 사항
- `.github/workflows/gemini-review.yml` 및 `.github/scripts/gemini_review.py` 변경 건은 소유자께서 직접 수정하여 main 브랜치 반영을 권장합니다.