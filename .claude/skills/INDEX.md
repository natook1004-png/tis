# 공통 스킬 창고 (모든 AI가 같이 씀)

원본은 이 저장소(younghak-ai)의 `skills/`. 도구박스·TIS에는 `scripts/sync-skills.sh`로 같은 내용을 `.claude/skills/`에 복사한다(직접 고치지 말고 여기서 고친 뒤 다시 복사).

## 읽는 법
- **Claude Code**: 이 저장소의 `.claude/skills`가 `skills/`를 가리킨다 → 자동으로 읽힘. 도구박스·TIS는 복사본이 `.claude/skills/`에 있다.
- **Gemini**(`/gemini-review`·`/gemini-draft`, Hydrogen): `GEMINI.md`가 "작업 전에 skills/INDEX.md에서 맞는 스킬을 읽는다"를 지시한다.
- **Cursor**: `AGENTS.md`의 같은 문장.
- **Grok**(저장소 권한 없음): Claude가 필요한 SKILL.md 내용을 대화에 붙여 보낸다.

## 목록
| 스킬 | 언제 | 만든 곳 |
|---|---|---|
| agent-handoff | AI끼리 일 주고받기(지시·결과·PR·학습 형식) | Claude 2026-11-23 |
| jarvis-code-verify | 다른 AI가 "완료"라고 한 코드를 다시 확인 | 사용자 스킬 |
| ui-craft-check | 화면 만들거나 고칠 때 디자인 품질 점검 | 사용자 스킬 (Impeccable Apache-2.0 요약) |
| build-ui · no-ui-slop · ui-states | 화면 작업 순서·흔한 AI 화면 피하기·빈/오류/로딩 상태 | UXKIN MIT (THIRD_PARTY_SOURCES.md) |
| search-console-index-check | 구글 서치콘솔 색인 판정 | 사용자 스킬 |
| apps-script-safe-edit | 구글 Apps Script 안전 편집 | 사용자 스킬 |
| jarvis-blog-image-spec | 블로그 이미지 규격 | 사용자 스킬 |
| jarvis-content-factory | 한 번 조사 → 블로그·유튜브·쇼츠·인스타 | 사용자 스킬 |
| jarvis-tis-scoring | TIS 점수 원칙(분석만, 매매는 사용자) | 사용자 스킬 |
| tis-trading-gate-auditor | tis 키움 주문 관문·위험 한도 검토(검토용, 주문 코드 Merge는 사용자) | Gemini/Hydrogen 작성(소유자가 tis에 추가) |
| mexc-trading-gate-auditor | MEXC 주문 관문·레버리지·청산 여유·서명 검토 | Gemini/Hydrogen 작성 |
| tis-signal-backtest-reviewer | 지표 계산·시세 처리(NaN·빠진 봉·장 시간·KST) 검토 | Gemini/Hydrogen 작성 |
| cloudflare-wrangler-optimizer | wrangler 설정·바인딩·예약·비밀값 경계 점검(3개 저장소) | Gemini/Hydrogen 작성 |
| access-gate · cost-budget-gate · secret-lifecycle · storage-governance … | 영학AI 운영 규칙(권한·비용·비밀값·저장) | 영학AI 기존 |

## 새 스킬 넣기
1. `skills/<이름>/SKILL.md`(맨 위 `name`·`description`) — 비밀값·개인정보 금지
2. 이 표에 한 줄
3. PR(`owner:` 표시) → 다른 AI 검토 → Merge → `scripts/sync-skills.sh`로 다른 저장소에 복사 PR
