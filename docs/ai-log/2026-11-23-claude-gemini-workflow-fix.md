owner: claude

## 요청
dogubox·tis·younghak-ai의 `.github/workflows/gemini-unified.yml`에서 난 `Invalid workflow file (#L1)` 원인을 찾아 고치고 시험한 뒤 PR로 올린다.

## 원인
`if:` 식에 `startsWith(trim(github.event.comment.body), ...)`를 썼다. GitHub Actions 식에는 `trim()` 함수가 없어(내장: contains·startsWith·endsWith·format·join·toJSON·fromJSON·hashFiles·success·always·cancelled·failure) 파일 전체가 무효 처리됐다. 같은 문제가 예전 `gemini.yml`(dogubox·tis)에도 있었다.

## 바꾼 것
- `gemini-unified.yml`: `trim()` 제거. 댓글 명령은 `/gemini-draft`·`/gemini-check`만 받음 — `/gemini-review`는 기존 `gemini-review.yml`(배운 규칙을 먼저 읽음)이 받으므로, 둘 다 받으면 같은 PR에 검토가 두 번 달린다. 수동 실행(workflow_dispatch)으로는 세 명령 모두 가능.
- `gemini.yml`(dogubox·tis) 삭제: 같은 `trim()` 오류로 한 번도 돌지 않았고, 같은 명령을 `gemini-unified.yml`이 맡는다. 스크립트 `gemini_task.py`는 남김.
- `docs/learning/rules.jsonl`에 배운 규칙 1줄.

## 시험
- 워크플로 식 검사(YAML 읽기 + `${{ }}`·`if:`의 함수가 내장 목록에 있는지): 고치기 전 3건 → 고친 뒤 0건(저장소의 모든 워크플로).
- `gemini_unified_task.py` 문법 컴파일 통과.
- 브랜치를 올린 뒤 GitHub이 이 파일로 'Invalid workflow' 실패 실행을 만들지 않는지 확인. Merge 뒤 수동 실행(/gemini-check)으로 실제 실행 확인.

## 남은 일·위험
- 이 파일들은 PR 없이 main에 직접 올라왔다(Add .github/workflows/gemini-unified.yml). 다음부터 GEMINI.md 규칙대로 PR로.

## 후속 (같은 날)
- 수동 실행 시험에서 실행은 성공했지만 Gemini가 `gemini-2.5-flash ... no longer available`(404)을 돌려줌 → 기본 모델을 `gemini-review.yml`이 쓰는 `gemini-flash-latest`로 바꿈(워크플로·스크립트 둘 다). 저장소 변수 GEMINI_MODEL을 정하면 그 값이 우선.

## 후속 2 (같은 날)
- 모델 이름을 고친 뒤 수동 실행: 404는 사라졌고 Gemini가 503(과부하)을 돌려줌.
- `gemini_unified_task.py`에 재시도·대체 모델 추가: 429·500·503이면 같은 모델로 5초·15초 뒤 두 번 더, 그래도 안 되면 목록에서 찾은 다른 무료 flash 모델로. 대체 모델을 썼으면 댓글 끝에 적음.
- 가짜 응답으로 시험: 과부하→대체 모델 성공 / 404→재시도 없이 대체 후 실패 사유에 시도한 모델 목록 / 정상→한 번에 성공.
