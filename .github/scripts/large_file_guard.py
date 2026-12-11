"""큰 파일 공통 규칙 (도구박스·영학AI·tis 같은 사본, 2026-12-11).

- 90 KB를 넘는 파일은 더 키우지 않는다. 새 기능은 새 모듈에 만들고 큰 파일은 불러서 쓰기만 한다.
- AI가 만든 계획(/gemini-pr)이 90 KB 넘는 파일을 더 키우면 PR을 만들지 않고 이유를 돌려준다.
- "큰 파일 모듈 분리" 요청은 파일 전체를 보고 빌드 결과를 대조해야 하므로 Claude 담당이다.
  (Gemini 지시문은 파일 앞 12,000자만 받아 분리 계획을 낼 수 없다 → files [] 로 막힘)
원본: younghak-ai .github/scripts/large_file_guard.py. 고치면 세 저장소에 같이 반영한다.
"""
import os
import re

LIMIT_BYTES = 90_000

PROMPT_RULE = (
    "\n[큰 파일 규칙 — 꼭 지킴]\n"
    f"- {LIMIT_BYTES // 1000} KB(={LIMIT_BYTES} B)를 넘는 파일에는 코드를 덧붙이지 않는다. 그런 파일을 더 크게 만드는 계획은 자동으로 거절된다.\n"
    "- 새 기능·새 함수·새 상수는 새 모듈 파일에 만들고, 큰 파일에는 import 한 줄과 호출만 넣는다"
    " (예: 도구박스 build_<영역>.py, 영학AI hq/src/<기능>.js, tis src/<영역>/<기능>.ts).\n"
    "- 큰 파일을 나누는(모듈 분리) 작업은 하지 않는다. Claude 담당이다.\n"
)

SPLIT_REQUEST_COMMENT = (
    "### 큰 파일 분리는 Claude 담당입니다\n\n"
    "- 이 요청은 90 KB 넘는 파일을 모듈로 나누는 일입니다. 파일 전체를 읽고 분리 전후 빌드 결과를 대조해야 해서 "
    "`/gemini-pr`(파일 앞부분만 봄)로는 하지 않습니다.\n"
    "- 바뀐 것 없음. Claude가 PR로 처리합니다."
)

_SPLIT_RE = re.compile(r"(\d+\s*KB\s*초과.*분리|모듈\s*분리|파일\s*분리|split\s+(?:the\s+)?(?:large|big)\s+file)", re.I)


def is_split_request(title: str = "", body: str = "") -> bool:
    """큰 파일 분리 요청이면 True (영학AI 큰 파일 신호 제목: '[신호] <저장소> <파일> 90KB 초과 모듈 분리 필요')."""
    return bool(_SPLIT_RE.search(f"{title or ''}\n{(body or '')[:2000]}"))


def _size_on_disk(base_dir: str, path: str) -> int:
    target = os.path.join(base_dir, path)
    try:
        return os.path.getsize(target) if os.path.isfile(target) else 0
    except OSError:
        return 0


def load_caps(base_dir: str = ".") -> dict:
    """저장소 large-files.json 의 caps(이미 큰 파일의 상한). 없으면 빈 dict."""
    try:
        import json
        with open(os.path.join(base_dir, "large-files.json"), encoding="utf-8") as f:
            caps = json.load(f).get("caps") or {}
        return {str(k): int(v) for k, v in caps.items()}
    except Exception:
        return {}


def oversized_growth(plan: dict, base_dir: str = ".", limit: int = LIMIT_BYTES) -> list:
    """한도(이미 큰 파일은 large-files.json caps 상한)를 넘으면서 지금보다 커지는 파일 [(path, 지금 B, 새 B)].
    content 없는 항목은 건너뜀. 저장소 시험(large-files 시험)과 같은 기준."""
    out = []
    caps = load_caps(base_dir)
    files = plan.get("files") if isinstance(plan, dict) else None
    for entry in files if isinstance(files, list) else []:
        if not isinstance(entry, dict) or not isinstance(entry.get("content"), str):
            continue
        path = str(entry.get("path") or "").lstrip("/")
        new = len(entry["content"].encode("utf-8"))
        old = _size_on_disk(base_dir, path)
        if new > caps.get(path, limit) and new > old:
            out.append((path, old, new))
    return out


def check_plan_sizes(plan: dict, base_dir: str = ".", limit: int = LIMIT_BYTES) -> None:
    """큰 파일을 더 키우는 계획이면 ValueError (PR을 만들지 않음)."""
    bad = oversized_growth(plan, base_dir, limit)
    if bad:
        detail = ", ".join(f"{p} {o}→{n} B" for p, o, n in bad)
        raise ValueError(
            f"큰 파일 규칙: {limit} B 넘는 파일을 더 키우는 계획입니다({detail}). "
            "새 기능은 새 모듈 파일에 만들고 큰 파일에는 import와 호출만 넣어 주세요."
        )
