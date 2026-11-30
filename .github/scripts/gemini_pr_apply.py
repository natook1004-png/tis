"""/gemini-pr: Gemini가 만든 변경 계획(JSON)을 검사한 뒤 gemini/* 브랜치에 커밋하고 PR을 연다.

원본: Gemini 번들 gemini_unified_pr_upgrade_bundle.zip(2026-11-26). Claude가 검토하며 다음을 고쳤다.
- 경로 정리: lstrip("./")는 ".github" 같은 이름의 앞 글자까지 지운다 → 앞의 "./"만 떼고 normpath로 확인
- 모든 저장소에서 막는 경로: .github/ (워크플로 권한 상승 방지), .git/, wrangler.*, .dev.vars, .env*, 비밀키·인증서 파일
- tis는 주문 경로·위험 한도·키·스위치 관련 경로와, 바뀐 줄 속 owner-gate 단어를 추가로 막는다(주문 코드 Merge는 소유자만)
- 브랜치 이름 형식·이미 있는 브랜치 덮어쓰기 금지, 파일 수·크기 제한
- 커밋 작성자를 소유자 이름이 아닌 봇으로(누가 썼는지 섞이지 않게)
- PR만 만든다. Merge·강제 푸시는 하지 않는다.
"""
import json
import os
import posixpath
import re
import subprocess
import urllib.request

MAX_FILES = 10
MAX_FILE_BYTES = 100_000
BRANCH_RE = re.compile(r"^gemini/[A-Za-z0-9][A-Za-z0-9._\-/]{0,79}$")

# 모든 저장소에서 금지
BLOCKED_ALL_RE = re.compile(
    r"(^|/)\.github/|^\.git/|(^|/)\.git$|(^|/)wrangler\.(jsonc?|toml)$|(^|/)\.dev\.vars|(^|/)\.env($|\.)"
    r"|(^|/)[^/]*(secret|credential|private[-_]?key)[^/]*$|\.(pem|key|p12|pfx)$",
    re.I,
)
# tis 추가 금지(주문 경로·위험 한도·키·스위치)
BLOCKED_TIS_RE = re.compile(
    r"^src/trading/|^test/trading|^test/crypto-paper|(^|/)[^/]*(risk|switch|order|kiwoom|broker)[^/]*$",
    re.I,
)
# tis owner-gate.yml 과 같은 단어. GITHUB_TOKEN으로 연 PR에는 owner-gate가 돌지 않으므로 여기서 먼저 거절한다.
TIS_OWNER_WORDS_RE = re.compile(
    r"\b(submitOrder|placeOrder|cancelOrder|armedBroker|rejectingBroker|LIVE_TRADING_CONFIRM|TRADING_MODE|TRADING_HALT"
    r"|RISK_MAX_[A-Z_]+|KIWOOM_[A-Z_]+|TIS_TRADE_KEY|TICKER_ALLOWLIST|STRATEGY_ORDER_[A-Z_]+)\b"
)
SECRET_RE = re.compile(
    r"(sk_live_[A-Za-z0-9]{8,}|AIza[0-9A-Za-z_\-]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}"
    r"|xox[abp]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)"
)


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
    """tis: 새로 들어가거나 바뀐 줄에 주문·위험 한도·키·스위치 단어가 있으면 거절(소유자만 다루는 영역)."""
    for entry in plan["files"]:
        old = ""
        target = os.path.join(base_dir, entry["path"])
        if os.path.isfile(target):
            with open(target, "r", encoding="utf-8", errors="replace") as f:
                old = f.read()
        old_lines = set(old.splitlines())
        for line in entry["content"].splitlines():
            if line not in old_lines and TIS_OWNER_WORDS_RE.search(line):
                raise ValueError(f"tis owner-only word in changed line of {entry['path']} (소유자만 Merge하는 주문·위험 한도 영역)")


def _git(args, cwd):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


def create_pr_from_plan(plan: dict, repo_full_name: str, token: str, base_dir: str = ".", base: str = "main") -> dict:
    p = validate_pr_plan(plan, repo_full_name=repo_full_name)
    if repo_full_name.lower().endswith("/tis"):
        check_tis_owner_words(p, base_dir)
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
