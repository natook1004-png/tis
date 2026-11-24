---
name: jarvis-code-verify
description: "Re-verify code changes reported as done by an agent (Codex, another AI, or a background task) before trusting the report — especially for the younghak-ai / Jarvis project. Use this whenever someone says a code change, deployment, or implementation is 완료/배포됨/구현됨 and you need to independently confirm it actually happened, rather than taking the self-report at face value. Covers three checks - static correctness, presence of the exact intended change, and live/runtime confirmation."
---

# Jarvis Code Verification

에이전트(Codex, 다른 AI, 백그라운드 작업)가 "완료했다"고 보고한 코드 변경이나 배포를
**그대로 믿지 않고 직접 재확인**하기 위한 3단계 절차입니다.

원칙: 자기보고(self-report)는 신뢰의 시작점이 아니라 검증 대상입니다.
"됐다고 함" ≠ "된 것 확인함".

## 언제 사용하나

- Codex나 다른 에이전트가 "구현 완료", "배포 완료", "테스트 통과" 등을 보고했을 때
- 배포 후 실제로 새 코드가 살아있는지 확인해야 할 때
- 여러 파일에 걸친 변경사항이 실제로 다 반영됐는지 확인할 때
- 사용자가 "재검증해줘" / "진짜 됐는지 확인해줘" 라고 요청할 때

## 3단계 검증 절차

### 1단계: 정적 정합성 확인 (Static correctness)

코드가 문법적으로/구조적으로 온전한지 확인합니다.

```bash
# JS/Node 프로젝트
node --check <파일경로>

# Python
python -m py_compile <파일경로>

# 여러 파일 한번에
find . -name "*.js" -exec node --check {} \;
```

문법 에러가 있으면 "완료"가 아니라 즉시 실패로 판정합니다.

### 2단계: 의도한 변경이 실제로 존재하는지 확인 (Exact change presence)

보고 내용을 문자 그대로 믿지 말고, 코드에 그 변경이 **정확히** 들어있는지
grep으로 직접 찾습니다.

```bash
# 예: "lifecycleStage 컬럼 추가했다"는 보고를 받았다면
grep -n "lifecycleStage" schema.sql worker.js mcp.js

# 예: "새 MCP 도구 4개 추가했다"는 보고를 받았다면
grep -n "tool_name_1\|tool_name_2\|tool_name_3\|tool_name_4" mcp.js
```

체크리스트:
- [ ] 보고된 각 변경사항마다 최소 1개의 grep 매치가 있는가
- [ ] 매치된 위치가 의미상 맞는 곳인가 (단순 주석/문자열이 아니라 실제 로직인가)
- [ ] 보고에 없던 의도치 않은 변경(사이드이펙트)이 diff에 섞여 있지 않은가

```bash
git diff --stat   # 또는 파일 타임스탬프 비교
```

### 3단계: 라이브/런타임 확인 (Live confirmation)

"배포됐다"는 보고는 실제 운영 URL/서비스에서 반응이 바뀌었는지로만 확정합니다.
코드가 로컬에 있다고 배포된 게 아닙니다.

```bash
# 예: 새 라우트가 배포 전엔 401, 배포 후엔 404를 반환하는 것으로 구분
curl -s -o /dev/null -w "%{http_code}" https://<서비스-URL>/<새-라우트>

# 예: 버전 ID/커밋 해시가 실제 배포본에 반영됐는지 확인
curl -s https://<서비스-URL>/version
```

배포 전/후 응답이 다르다는 것을 **직접 관찰**해야 "배포 확인됨"으로 판정합니다.
에이전트가 알려준 버전 ID나 배포 로그만으로는 확정하지 않습니다.

## 판정 및 보고 형식

세 단계 모두 확인 후, 다음 형식으로 사용자에게 보고합니다:

```
✅/❌ 정적 검증: <결과 한 줄>
✅/❌ 변경 존재 확인: <grep으로 찾은 위치, 못 찾은 항목>
✅/❌ 라이브 확인: <실제 응답값, 배포 URL>

종합 판정: [완전히 확인됨 / 부분적으로만 확인됨 / 미확인 - 재작업 필요]
```

하나라도 실패하면 "완료"라고 보고하지 않고, 무엇이 안 됐는지 구체적으로 짚습니다.

## 자비스/younghak-ai 프로젝트 특이사항

- Codex가 배포는 하지 않는 원칙(사용자가 직접 배포 실행)이므로, "배포됨" 보고는
  항상 사용자 확인 여부를 먼저 물어봅니다.
- Expensive Generation Gate처럼 안전장치가 있는 코드는, 게이트가 실제로
  하드코딩된 기본값(예: 0)인지, 승인 엔드포인트에서만 뒤집히는지까지 grep으로 확인합니다.
- D1/워커 배포 같은 경우 버전 ID(version ID)를 사용자가 보고해도, 라이브 URL에
  실제로 그 버전의 코드 특징(새 라우트, 새 응답 등)이 나타나는지로 재확인합니다.
