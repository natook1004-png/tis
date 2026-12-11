"""/gemini-pr: Gemini가 만든 변경 계획(JSON)을 검사한 뒤 gemini/* 브랜치에 커밋하고 PR을 연다.

원본: Gemini 번들 gemini_unified_pr_upgrade_bundle.zip(2026-11-26). Claude가 검토하며 다음을 고쳤다.
- 경로 정리: lstrip("./")는 ".github" 같은 이름의 앞 글자까지 지운다 → 앞의 "./"만 떼고 normpath로 확인
- 모든 저장소에서 막는 경로: .github/ (워크플로 권한 상승 방지), .git/, wrangler.*, .dev.vars, .env*, 비밀키·인증서 파일
- tis는 주문 경로·위험 한도·키·스위치 관련 경로와, 바뀐 줄 속 owner-gate 단어를 추가로 막는다(주문 코드 Merge는 소유자만)
- 브랜치 이름 형식·이미 있는 브랜치 덮어쓰기 금지, 파일 수·크기 제한
- 커밋 작성자를 소유자 이름이 아닌 봇으로(누가 썼는지 섞이지 않게)
- PR만 만든다. Merge·강제 푸시는 하지 않는다.
"""
import difflib
import json
import os
import posixpath
import re
import subprocess
import urllib.request
from datetime import datetime, timedelta, timezone

MAX_FILES = 10
MAX_FILE_BYTES = 100_000
BRANCH_RE = re.compile(r"^(gemini|groq|openrouter|github-models|cerebras|mistral|ollama-cloud|ollama|workers-ai)/[A-Za-z0-9][A-Za-z0-9._\-/]{0,79}$")

# 모든 저장소에서 금지
BLOCKED_ALL_RE = re.compile(
    r"(^|/)\.github/|^\.git/|(^|/)\.git$|(^|/)wrangler\.(jsonc?|toml)$|(^|/)\.dev\.vars|(^|/)\.env($|\.)"
    r"|(^|/)[^/]*(secret|credential|private[-_]?key)[^/]*$|\.(pem|key|p12|pfx)$",
    re.I,
)
# tis 추가 금지(주문 경로·위험 한도·키·스위치)
BLOCKED_TIS_RE = re.compile(
    r"^src/trading/|^test/trading|^test/crypto-paper|^AUTO_DEPLOY$|^scripts/auto-deploy-guard\.mjs$"
    r"|(^|/)[^/]*(risk|switch|order|kiwoom|broker)[^/]*$",
    re.I,
)
# tis owner-gate.yml 과 같은 단어. GITHUB_TOKEN으로 연 PR에는 owner-gate가 돌지 않으므로 여기서 먼저 거절한다.
TIS_OWNER_WORDS_RE = re.compile(
    r"\b(submitOrder|placeOrder|cancelOrder|armedBroker|rejectingBroker|LIVE_TRADING_CONFIRM|TRADING_MODE|TRADING_HALT"
    r"|RISK_MAX_[A-Z_]+|KIWOOM_[A-Z_]+|TIS_TRADE_KEY|TICKER_ALLOWLIST|STRATEGY_ORDER_[A-Z_]+)\b"
)
# 모의투자(paper) 기간에도 항상 막는 단어: 실주문 무장·실거래 확인·키 (2026-12-10 HANDOFF 3번)
TIS_ALWAYS_WORDS_RE = re.compile(r"\b(armedBroker|LIVE_TRADING_CONFIRM|KIWOOM_[A-Z_]+|TIS_TRADE_KEY)\b")


def tis_paper_mode(base_dir: str = ".") -> bool:
    """main 기준 wrangler.jsonc TRADING_MODE=paper 이고 AUTO_DEPLOY 파일이 on 이면 모의투자 기간."""
    try:
        with open(os.path.join(base_dir, "AUTO_DEPLOY"), encoding="utf-8") as f:
            flag = f.read().strip().lower()
        with open(os.path.join(base_dir, "wrangler.jsonc"), encoding="utf-8") as f:
            m = re.search(r'"TRADING_MODE"\s*:\s*"([^"]*)"', f.read())
    except OSError:
        return False
    return flag == "on" and bool(m) and m.group(1) == "paper"


SECRET_RE = re.compile(
    r"(sk_live_[A-Za-z0-9]{8,}|AIza[0-9A-Za-z_\-]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}"
    r"|xox[abp]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)"
)
# .github/ 수정 요청에는 docs/ai-log PR을 만들지 않고 이 문장만 남긴다.
GITHUB_LOCAL_PR_COMMENT = "`.github/` 수정은 로컬 직접 PR 필요"
_TITLE_TAG_RE = re.compile(r"\[[^\[\]]*\]")
_GITHUB_EDIT_RE = re.compile(r"\.github(?:/|\\|(?![\w.]))")


def normalize_title(title: str) -> str:
    """소문자로 바꾸고 [태그]·문장부호·공백을 뺀 비교용 제목."""
    s = str(title or "").lower()
    prev = None
    while prev != s:
        prev = s
        s = _TITLE_TAG_RE.sub("", s)
    return "".join(ch for ch in s if ch.isalnum())


def titles_similar(a: str, b: str) -> bool:
    na, nb = normalize_title(a), normalize_title(b)
    if not na or not nb:
        return False
    if na == nb:
        return True
    return difflib.SequenceMatcher(None, na, nb).ratio() >= 0.85


def _parsed_time(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def find_duplicate_pr(pulls, branch: str, title: str, now=None):
    """같은 head 브랜치의 열린 PR, 또는 제목이 거의 같은 열린 PR·24시간 안 머지된 PR."""
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    cutoff = now - timedelta(hours=24)
    branch_hit = None
    title_hit = None
    for pr in pulls or []:
        if not isinstance(pr, dict) or not pr.get("number"):
            continue
        state = pr.get("state")
        head = pr.get("head") if isinstance(pr.get("head"), dict) else {}
        if branch_hit is None and state == "open" and branch and head.get("ref") == branch:
            branch_hit = pr
        merged_at = _parsed_time(pr.get("merged_at"))
        in_window = state == "open" or (merged_at is not None and merged_at >= cutoff)
        if title_hit is None and in_window and titles_similar(str(pr.get("title") or ""), title):
            title_hit = pr
    return branch_hit or title_hit


def duplicate_comment(number) -> str:
    return f"같은 작업의 PR #{number} 이 있어 새로 만들지 않았습니다."


def request_needs_github_edit(*parts: str) -> bool:
    return _GITHUB_EDIT_RE.search("\n".join(p or "" for p in parts)) is not None


def plan_paths(plan) -> list:
    files = plan.get("files") if isinstance(plan, dict) else None
    if not isinstance(files, list):
        return []
    out = []
    for entry in files:
        if not isinstance(entry, dict):
            continue
        p = str(entry.get("path") or "").strip().replace("\\", "/")
        while p.startswith("./"):
            p = p[2:]
        if p:
            out.append(p)
    return out


def plan_blocked_as_github_edit(plan, *request_texts: str) -> bool:
    """.github/ 파일을 넣거나, .github/ 요청에 대한 docs/ai-log 우회 PR이면 만들지 않는다."""
    paths = plan_paths(plan)
    if any(p == ".github" or p.startswith(".github/") for p in paths):
        return True
    if request_needs_github_edit(*request_texts) and paths and all(
        p == "docs/ai-log" or p.startswith("docs/ai-log/") for p in paths
    ):
        return True
    return False


def normalize_path(raw: str) -> str:
    p = str(raw or "").strip().replace("\\", "/")
    while p.startswith("./"):
        p = p[2:]
    if not p or p.startswith("/") or "\x00" in p:
        raise ValueError(f"invalid path: {raw!r}")
    norm = posixpath.normpath(p)
    if norm != p or norm.startswith("..") or "/../" in "/" + norm + "/":
        raise ValueError(f"invalid path: {raw!r}")
    return norm


NOOP_QUESTION_TITLE_RE = re.compile(
    r"^\s*(질문\s*:|구현\s*안\s*함\s*:)|(\(\s*구현\s*안\s*함\s*\)|구현\s*전\s*(확인|질문)|확인\s*질문|전체\s*내용\s*확인|시험\s*구조\s*확인\s*필요)",
    re.I,
)
NOOP_BRANCH_RE = re.compile(r"-(question|clarification|skip)$", re.I)
QUESTION_NOOP_COMMENT = "구현 코드 없이 질문·미구현 안내만 담은 PR 계획이라 생성을 중단합니다. 필요한 파일 경로나 스펙을 이슈 본문에 보강한 뒤 다시 실행해 주세요."


def is_question_or_noop_plan(plan: dict) -> bool:
    if not isinstance(plan, dict):
        return False
    title = str(plan.get("title") or "").strip()
    branch = str(plan.get("branch") or "").strip()
    return bool(NOOP_QUESTION_TITLE_RE.search(title) or NOOP_BRANCH_RE.search(branch))



def expand_edits(plan: dict, base_dir: str = ".") -> dict:
    """files[].edits 를 현재 파일에 적용해 content 로 바꾼다."""
    files = plan.get("files") if isinstance(plan, dict) else None
    if not isinstance(files, list):
        return plan
    out = []
    for entry in files:
        if not isinstance(entry, dict) or (isinstance(entry.get("content"), str) and bool(entry.get("content"))) or not isinstance(entry.get("edits"), list):
            out.append(entry)
            continue
        path = str(entry.get("path") or "")
        target = os.path.join(base_dir, path)
        if ".." in path or not os.path.isfile(target):
            raise ValueError(f"edits 대상 파일이 없습니다: {path}")
        with open(target, "r", encoding="utf-8", errors="replace") as f:
            text = f.read()
        for i, ed in enumerate(entry["edits"]):
            old, new = (ed or {}).get("old"), (ed or {}).get("new")
            if not isinstance(old, str) or not isinstance(new, str) or not old:
                raise ValueError(f"edits 형식 오류: {path} #{i + 1}")
            n = text.count(old)
            if n != 1:
                raise ValueError(f"edits old 가 {n}번 나옵니다(정확히 1번이어야 함): {path} #{i + 1}")
            text = text.replace(old, new, 1)
        out.append({"path": path, "content": text})
    return {**plan, "files": out}


def validate_pr_plan(plan: dict, repo_full_name: str = "") -> dict:
    """계획을 검사하고 정리된 사본을 돌려준다. 문제가 있으면 ValueError."""
    if not isinstance(plan, dict):
        raise ValueError("plan must be an object")
    branch = str(plan.get("branch", "")).strip()
    if not BRANCH_RE.match(branch) or ".." in branch or branch.endswith((".lock", "/")) or "//" in branch:
        raise ValueError("branch must look like gemini/<short-name>")
    files = plan.get("files")
    if not isinstance(files, list) or not files:
        raise ValueError("files must be a non-empty list")
    if len(files) > MAX_FILES:
        raise ValueError(f"too many files ({len(files)} > {MAX_FILES})")
    is_tis = repo_full_name.lower().endswith("/tis")
    clean, seen = [], set()
    for entry in files:
        if not isinstance(entry, dict):
            raise ValueError("each file must be an object")
        path = normalize_path(entry.get("path", ""))
        content = entry.get("content")
        if path in seen:
            raise ValueError(f"duplicate path: {path}")
        seen.add(path)
        if BLOCKED_ALL_RE.search(path):
            raise ValueError(f"blocked path: {path}")
        if is_tis and BLOCKED_TIS_RE.search(path):
            raise ValueError(f"forbidden tis path (owner only): {path}")
        if not isinstance(content, str):
            raise ValueError(f"content must be text: {path}")
        if len(content.encode("utf-8")) > MAX_FILE_BYTES:
            raise ValueError(f"file too large: {path}")
        if SECRET_RE.search(content):
            raise ValueError(f"secret-like pattern in {path}")
        clean.append({"path": path, "content": content})
    title = str(plan.get("title") or f"gemini: {branch}").strip()[:200]
    body = str(plan.get("body") or "").strip()
    if not body.startswith("owner: gemini"):
        body = "owner: gemini\n\n" + body
    return {"branch": branch, "title": title, "body": body[:20000], "files": clean}


def parse_plan_text(text: str) -> dict:
    """Gemini 응답에서 JSON 계획을 꺼낸다(```json 블록 또는 맨 바깥 중괄호)."""
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text or "", re.S)
    raw = m.group(1) if m else (text or "")[(text or "").find("{"): (text or "").rfind("}") + 1]
    try:
        # strict=False: 파일 내용에 줄바꿈·탭이 이스케이프 없이 들어와도 받는다(2026-11-30 dogubox#205 'Invalid control character' 중단)
        return json.loads(raw, strict=False)
    except Exception as exc:
        raise ValueError(f"plan is not valid JSON: {exc}") from exc


def check_tis_owner_words(plan: dict, base_dir: str = ".") -> None:
    """tis: 새로 들어가거나 바뀐 줄에 주문·위험 한도·키·스위치 단어가 있으면 거절(소유자만 다루는 영역).
    모의투자 기간(paper + AUTO_DEPLOY=on)에는 실주문 무장·실거래 확인·키 단어만 거절한다. 경로 금지는 그대로."""
    words = TIS_ALWAYS_WORDS_RE if tis_paper_mode(base_dir) else TIS_OWNER_WORDS_RE
    for entry in plan["files"]:
        if entry["path"].startswith("docs/") and entry["path"].endswith(".md"):
            continue
        old = ""
        target = os.path.join(base_dir, entry["path"])
        if os.path.isfile(target):
            with open(target, "r", encoding="utf-8", errors="replace") as f:
                old = f.read()
        old_lines = set(old.splitlines())
        for line in entry["content"].splitlines():
            if line not in old_lines and words.search(line):
                raise ValueError(f"tis owner-only word in changed line of {entry['path']} (소유자만 Merge하는 주문·위험 한도 영역)")


def _git(args, cwd):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


SHRINK_MIN_LINES = 40
SHRINK_KEEP_RATIO = 0.7


def check_no_big_shrink(plan: dict, base_dir: str = ".") -> None:
    """2026-12-10: #89 가 src/server.ts 를 461→229줄로 덮어써 평가·스캔이 빈 함수가 됨. 기존 파일을 30% 넘게 줄이면 PR 을 만들지 않는다(영학AI 와 같은 규칙)."""
    root = os.path.realpath(base_dir)
    for entry in plan["files"]:
        target = os.path.realpath(os.path.join(root, entry["path"]))
        if not os.path.isfile(target):
            continue
        with open(target, encoding="utf-8", errors="replace") as f:
            old_n = len(f.read().splitlines())
        new_n = len(entry["content"].splitlines())
        if old_n >= SHRINK_MIN_LINES and new_n < old_n * SHRINK_KEEP_RATIO:
            raise ValueError(f"existing file would shrink {old_n}→{new_n} lines: {entry['path']} (기존 내용을 잘라 덮어쓴 것으로 보여 PR을 만들지 않음. 기존 줄은 그대로 두고 필요한 부분만 추가할 것)")


def create_pr_from_plan(plan: dict, repo_full_name: str, token: str, base_dir: str = ".", base: str = "main") -> dict:
    p = validate_pr_plan(plan, repo_full_name=repo_full_name)
    if repo_full_name.lower().endswith("/tis"):
        check_tis_owner_words(p, base_dir)
    check_no_big_shrink(p, base_dir)
    branch = p["branch"]
    if _git(["ls-remote", "--heads", "origin", branch], base_dir).strip():
        raise ValueError(f"branch already exists: {branch}")

    _git(["config", "user.name", "gemini-bot"], base_dir)
    _git(["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"], base_dir)
    _git(["checkout", "-b", branch], base_dir)
    root = os.path.realpath(base_dir)
    for entry in p["files"]:
        target = os.path.realpath(os.path.join(root, entry["path"]))
        if not target.startswith(root + os.sep):
            raise ValueError(f"path escapes repository: {entry['path']}")
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            f.write(entry["content"])
        _git(["add", "--", entry["path"]], base_dir)
    if not _git(["diff", "--cached", "--name-only"], base_dir).strip():
        raise ValueError("no changes against main")
    _git(["commit", "-m", p["title"]], base_dir)
    _git(["push", "origin", f"HEAD:refs/heads/{branch}"], base_dir)

    req = urllib.request.Request(
        f"https://api.github.com/repos/{repo_full_name}/pulls",
        data=json.dumps({"title": p["title"], "body": p["body"], "head": branch, "base": base}).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))
