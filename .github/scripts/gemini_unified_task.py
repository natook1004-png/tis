import json
import re
import os
import subprocess
import urllib.error
import urllib.request

try:  # 큰 파일 공통 규칙 (large_file_guard.py, 세 저장소 같은 사본)
    from large_file_guard import PROMPT_RULE as _LF_RULE, SPLIT_REQUEST_COMMENT as _LF_SPLIT_COMMENT
    from large_file_guard import check_plan_sizes as _lf_check, is_split_request as _lf_is_split
except Exception:  # 모듈이 없어도 기존 흐름은 그대로
    _LF_RULE, _LF_SPLIT_COMMENT = "", ""
    def _lf_check(plan, *a, **k): return None
    def _lf_is_split(*a, **k): return False

MAX_CONTEXT_CHARS = 24000


def read_file_safe(path: str, limit: int = 3500) -> str:
    if not os.path.exists(path):
        return ""
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        if len(content) > limit:
            return content[:limit] + "\n... (길이 제한으로 일부 생략됨)"
        return content
    except OSError as exc:
        return f"(파일 읽기 실패: {exc})"


def read_rules_tail(path: str = "docs/learning/rules.jsonl", max_lines: int = 20, limit: int = 2500) -> str:
    if not os.path.exists(path):
        return ""
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            lines = [line.strip() for line in f if line.strip()]
        tail = "\n".join(lines[-max_lines:])
        if len(tail) > limit:
            return tail[-limit:]
        return tail
    except OSError:
        return ""


def is_excluded(filename: str, exclude_prefixes: list[str]) -> bool:
    for prefix in exclude_prefixes:
        p = prefix.strip()
        if not p:
            continue
        if p.endswith("/") and filename.startswith(p):
            return True
        if filename == p or filename.endswith("/" + p):
            return True
    return False


def github_get_json(token: str, url: str):
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_pr_diff_from_api(
    token: str,
    repo_full_name: str,
    pr_number: int,
    exclude_prefixes: list[str],
    limit: int = 9000,
) -> str:
    url = f"https://api.github.com/repos/{repo_full_name}/pulls/{pr_number}/files?per_page=30"
    files = github_get_json(token, url)
    if not files:
        return "(PR 변경 파일 없음)"

    chunks = []
    total_len = 0
    for item in files:
        filename = item.get("filename", "")
        if is_excluded(filename, exclude_prefixes):
            chunks.append(f"### {filename} (보안/크기 정책상 diff 전송 제외)")
            continue
        status = item.get("status", "")
        additions = item.get("additions", 0)
        deletions = item.get("deletions", 0)
        patch = item.get("patch") or "(바이너리 또는 diff 미제공)"
        block = f"### {filename} ({status}, +{additions}/-{deletions})\n```diff\n{patch}\n```"
        if total_len + len(block) > limit:
            remaining = max(0, limit - total_len)
            if remaining > 120:
                chunks.append(block[:remaining] + "\n... (PR diff 길이 제한으로 일부 생략됨)")
            break
        chunks.append(block)
        total_len += len(block) + 2

    return "\n\n".join(chunks)


def get_git_diff_safe(
    token: str,
    repo_full_name: str,
    issue_number: int,
    is_pr: bool,
    exclude_prefixes: list[str],
    limit: int = 9000,
) -> str:
    if is_pr and token and repo_full_name:
        try:
            return get_pr_diff_from_api(token, repo_full_name, issue_number, exclude_prefixes, limit=limit)
        except Exception:
            pass

    try:
        proc = subprocess.run(
            ["git", "diff", "HEAD~1", "HEAD"],
            capture_output=True,
            text=True,
            check=False,
        )
        diff = proc.stdout.strip() or "(변경 내역 없음)"
        if len(diff) > limit:
            return diff[:limit] + "\n... (diff 길이 제한으로 일부 생략됨)"
        return diff
    except OSError as exc:
        return f"(diff 조회 실패: {exc})"


def build_prompt(
    command: str,
    issue_number: int,
    issue_title: str,
    issue_body: str,
    is_pr: bool,
    guides_block: str,
    diff_text: str,
) -> str:
    task_guide = {
        "/gemini-draft": (
            "이슈와 저장소 규칙(AGENTS.md, GEMINI.md, LEARNED_RULES)을 바탕으로 작업 초안을 작성하세요.\n"
            "반드시 포함: 1. 바꿀 위치(파일/모듈) 2. 코드 초안 3. 시험 방법 4. 위험 요소·롤백."
        ),
        "/gemini-review": (
            "변경 사항(diff)과 저장소 규칙을 기준으로 독립 코드 리뷰를 작성하세요.\n"
            "형식: 심각도(높음/중간/낮음) + 문제 / 근거 / 고칠 방법. 시크릿 노출·임의 파일 삭제·tis 주문 게이트 우회 위험을 최우선 확인하세요."
        ),
        "/gemini-check": (
            "본문과 변경 사항 속 숫자, 비용/한도 게이트, 테스트 주장, 출처를 검증하세요.\n"
            "출처 불명확 항목, 계산 검증 포인트, 과장 또는 미검증 단정을 짚어주세요."
        ),
    }[command]

    context_block = (
        f"{guides_block}\n\n"
        f"[대상 구분]\n{'Pull Request' if is_pr else 'Issue'} #{issue_number} - {issue_title}\n"
        f"[본문]\n{(issue_body or '(본문 없음)')[:3000]}\n\n"
        f"[변경 내역]\n{diff_text}"
    )

    if len(context_block) > MAX_CONTEXT_CHARS:
        context_block = context_block[:MAX_CONTEXT_CHARS] + "\n... (전체 문맥 길이 제한 적용)"

    return (
        f"명령: {command}\n"
        f"{task_guide}\n\n"
        f"추측으로 파일 경로·테스트 결과·버전 ID·출처를 지어내지 말고, 불확실한 부분은 명시하세요.\n\n"
        f"{context_block}"
    )


def call_gemini(api_key: str, model: str, prompt: str, json_mode: bool = False) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    gen = {"temperature": 0.2}
    if json_mode:  # /gemini-pr 계획: JSON 으로만 답하게(형식 오류로 중단되던 문제, 2026-11-30)
        gen["responseMimeType"] = "application/json"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": gen,
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=150 if json_mode else 45) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        candidates = data.get("candidates") or []
        parts = ((candidates[0].get("content") or {}).get("parts")) if candidates else []
        texts = [p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text")]
        return "\n".join(texts).strip() or "(응답 텍스트가 비어 있습니다.)"
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Gemini API HTTP {exc.code}: {body}") from exc
    except Exception as exc:
        raise RuntimeError(f"Gemini API 호출 실패: {exc}") from exc


def fallback_models(api_key: str, primary: str) -> list:
    """generateContent가 되는 gemini-N-flash(-lite) 모델을 최신순으로(목록 조회 실패 시 빈 목록)."""
    import re
    try:
        req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
                                     headers={"x-goog-api-key": api_key})
        with urllib.request.urlopen(req, timeout=30) as r:
            models = json.loads(r.read()).get("models", [])
    except Exception:
        return []
    pat = re.compile(r"^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$")
    names = [m["name"].split("/", 1)[-1] for m in models if "generateContent" in m.get("supportedGenerationMethods", [])]
    cands = [n for n in names if pat.match(n) and n != primary]
    cands.sort(key=lambda n: (float(pat.match(n).group(1)), pat.match(n).group(2) is None), reverse=True)
    return cands[:3]


def _call_free_openai_compat(url: str, token: str, model: str, prompt: str, json_mode: bool = False) -> str:
    payload = {"model": model, "temperature": 0.2, "max_tokens": 4096, "messages": [{"role": "user", "content": prompt[:24000]}]}
    if json_mode and "api.groq.com" in url:
        payload["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}", "User-Agent": "younghak-ai-task/1.0 (+github-actions)"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return (((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()


def _call_free_cf_ai(account_id: str, token: str, prompt: str) -> str:
    model = os.environ.get("CF_AI_MODEL", "@cf/google/gemma-4-26b-a4b-it").strip() or "@cf/google/gemma-4-26b-a4b-it"
    url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}"
    req = urllib.request.Request(
        url,
        data=json.dumps({"messages": [{"role": "user", "content": prompt[:20000]}], "max_tokens": 2048, "temperature": 0.2}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}", "User-Agent": "younghak-ai-task/1.0 (+github-actions)"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    res = data.get("result")
    return (res if isinstance(res, str) else str((res or {}).get("response") or "")).strip()


def _cerebras_models(hdr: dict) -> list:
    """모델 순서: 코드 > 큰 모델 > 기타 > 8b > 생각 모델(긴 입력에서 빈 답, 2026-12-10)."""
    model = os.environ.get("CEREBRAS_MODEL", "").strip()
    if model:
        return [model]
    with urllib.request.urlopen(urllib.request.Request("https://api.cerebras.ai/v1/models", headers=hdr), timeout=30) as r:
        ids = [str(m.get("id") or "") for m in (json.loads(r.read()).get("data") or []) if m.get("id")]
    if not ids:
        raise RuntimeError("Cerebras 모델 목록이 비어 있음")

    def rank(i):
        if re.search(r"gpt-oss|thinking|reason|\br1\b", i, re.I):
            return 4
        if re.search(r"coder", i, re.I):
            return 0
        if re.search(r"70b|235b|480b|32b|scout|maverick", i, re.I):
            return 1
        if re.search(r"8b", i, re.I):
            return 3
        return 2
    return sorted(ids, key=rank)


def _call_cerebras(token: str, prompt: str, json_mode: bool = False) -> tuple:
    """2026-12-10: Cerebras 무료(큰 입력 6만 자). 최대 3개 모델 차례로 — 빈 답이면 다음. gpt-oss 는 reasoning_effort=low."""
    hdr = {"Authorization": f"Bearer {token}", "User-Agent": "younghak-ai-task/1.0 (+github-actions)"}
    last = None
    for model in _cerebras_models(hdr)[:3]:
        payload = {"model": model, "temperature": 0.2, "max_tokens": 8192, "messages": [{"role": "user", "content": prompt[:60000]}]}
        if "gpt-oss" in model:
            payload["reasoning_effort"] = "low"
        req = urllib.request.Request("https://api.cerebras.ai/v1/chat/completions", data=json.dumps(payload).encode("utf-8"),
                                     headers={"Content-Type": "application/json", **hdr}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            text = (((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
            if text:
                return text, "cerebras:" + model
            last = RuntimeError("빈 응답")
        except Exception as exc:
            last = exc
        print(f"provider=cerebras model={model} status=retry reason={type(last).__name__}", flush=True)
    raise last or RuntimeError("Cerebras 빈 응답")


GROQ_MODEL = os.environ.get("GROQ_MODEL", "").strip() or "qwen/qwen3.8-27b"  # 2026-12-11: llama-3.3-70b-versatile 404(영학AI 와 같은 기본값)
OPENROUTER_MODEL = os.environ.get("OPENROUTER_MODEL", "").strip() or "meta-llama/llama-3.3-70b-instruct:free"


def _openrouter_free_models() -> list:
    """값이 0원인 :free 모델을 문맥 긴 순으로(정한 모델이 404 로 사라졌을 때)."""
    req = urllib.request.Request("https://openrouter.ai/api/v1/models", headers={"User-Agent": "younghak-ai-task/1.0 (+github-actions)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.loads(r.read()).get("data") or []
    out = []
    for m in data:
        mid = str(m.get("id") or "")
        pr = m.get("pricing") or {}
        if mid.endswith(":free") and str(pr.get("prompt", "1")) in ("0", "0.0") and str(pr.get("completion", "1")) in ("0", "0.0"):
            out.append((int(m.get("context_length") or 0), mid))
    return [mid for _, mid in sorted(out, reverse=True)]


def _call_openrouter(token: str, prompt: str) -> tuple:
    """OpenRouter 무료(:free)만. 정한 모델이 404·400 이면 지금 있는 무료 모델(문맥 긴 순)로 최대 2번 더."""
    models = [OPENROUTER_MODEL]
    last = None
    for attempt in range(3):
        model = models[0]
        try:
            return _call_free_openai_compat("https://openrouter.ai/api/v1/chat/completions", token, model, prompt, False), "openrouter:" + model
        except urllib.error.HTTPError as exc:
            last = exc
            if exc.code not in (400, 404) or attempt == 2:
                raise
            models = [m for m in _openrouter_free_models() if m != model] or [model]
            print(f"provider=openrouter model={model} status=retry http={exc.code} next={models[0]}", flush=True)
    raise last or RuntimeError("OpenRouter 실패")


_RR_CALLS = 0


def rr_start() -> int:
    """쓸 때마다 시작 AI 를 한 칸씩(2026-12-09 사장님 '1번 다음 2번 다음 3번 순환'). GitHub 실행 번호 + 실행 안 호출 횟수."""
    global _RR_CALLS
    n = int(os.environ.get("GITHUB_RUN_NUMBER", "0") or 0) + _RR_CALLS
    _RR_CALLS += 1
    return n


def _json_ok(txt) -> bool:
    """json_mode 응답이 계획 JSON 으로 읽히는지(코드 블록 표시는 벗겨서). 순환으로 다른 AI 가 깨진 JSON 을 주면 다음 AI 로."""
    t = str(txt or "").strip()
    t = re.sub(r"^```(?:json)?\s*|```\s*$", "", t).strip()
    try:
        json.loads(t)
        return True
    except ValueError:
        i, j = t.find("{"), t.rfind("}")
        if 0 <= i < j:
            try:
                json.loads(t[i:j + 1])
                return True
            except ValueError:
                return False
        return False


def _branch_prefix_for(used: str) -> str:
    u = str(used or "").lower()
    for p in ("groq", "openrouter", "github-models", "cerebras", "mistral", "ollama-cloud", "ollama", "workers-ai"):
        if p in u:
            return p
    if "workers" in u or "@cf/" in u:
        return "workers-ai"
    return "gemini"

def call_gemini_retry(api_key: str, model: str, prompt: str, json_mode: bool = False) -> tuple:
    """무료 AI 순환: Gemini · Groq · OpenRouter · Workers AI · GitHub Models 중 시작 AI 가 쓸 때마다 한 칸씩, 실패하면 다음(한 바퀴). (응답, 쓴 모델)"""
    steps = []
    if api_key:
        steps.append(("gemini", lambda p: _call_gemini_retry_only(api_key, model, p, json_mode)))
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if groq_key:
        steps.append(("groq", lambda p: (_call_free_openai_compat("https://api.groq.com/openai/v1/chat/completions", groq_key, GROQ_MODEL, p, json_mode), "groq:" + GROQ_MODEL)))
    or_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if or_key:  # OpenRouter 무료(:free) 모델만
        steps.append(("openrouter", lambda p: _call_openrouter(or_key, p)))
    cb_key = os.environ.get("CEREBRAS_API_KEY", "").strip()
    if cb_key:
        steps.append(("cerebras", lambda p: _call_cerebras(cb_key, p, json_mode)))
    cf_acct = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    cf_tok = os.environ.get("CLOUDFLARE_AI_TOKEN", "").strip()
    if cf_acct and cf_tok:
        steps.append(("workers-ai", lambda p: (_call_free_cf_ai(cf_acct, cf_tok, p), "workers-ai:gemma-4-26b")))
    # GitHub Models 는 2026-07-30 서비스 종료(models.github.ai 는 200 'OK' 만 응답) → 2026-12-14 제거
    if not steps:
        raise RuntimeError("모든 무료 AI 키 없음")
    k = rr_start() % len(steps)
    last_err = None
    for name, fn in steps[k:] + steps[:k]:  # 2026-12-11: 실패 줄에 AI 이름(예전엔 provider=step 으로 가려짐)
        try:
            txt, used = fn(prompt)
            if txt and json_mode and not _json_ok(txt):
                last_err = RuntimeError(f"{used}: 계획 JSON 형식 아님")  # 마지막 실패 사유가 앞 AI 의 404 로 가려지지 않게
                print(f"provider={used} status=bad-json (다음 AI)", flush=True)
                continue
            if txt:
                return txt, used
        except Exception as exc:
            last_err = exc
            code = re.search(r"\b([45]\d\d)\b", str(exc))
            print(f"provider={name} status=fail reason={type(exc).__name__}{(' http=' + code.group(1)) if code else ''}", flush=True)
    raise last_err or RuntimeError("모든 무료 AI 백업 호출 실패")


def _call_gemini_retry_only(api_key: str, model: str, prompt: str, json_mode: bool = False) -> tuple:
    """과부하·일시 오류(429·500·503)면 같은 모델로 두 번 더(5초·15초 뒤), 그래도 안 되면 다른 무료 flash 모델로. (응답, 쓴 모델)"""
    import time
    last = None
    tried = [model]
    for wait in (0, 5, 15):
        if wait:
            time.sleep(wait)
        try:
            return call_gemini(api_key, model, prompt, json_mode), model
        except RuntimeError as exc:
            last = exc
            if not (any(f"HTTP {c}" in str(exc) for c in (429, 500, 503)) or "timed out" in str(exc)):
                break
    for alt in fallback_models(api_key, model):
        tried.append(alt)
        try:
            return call_gemini(api_key, alt, prompt, json_mode), alt
        except RuntimeError as exc:
            last = exc
    raise RuntimeError(f"{last} (시도한 모델: {', '.join(tried)})")


PR_PROMPT = (
    "명령: /gemini-pr\n"
    "이슈 요청을 실제 파일 변경으로 만드세요. 결과는 아래 형식의 JSON 하나만 출력합니다(설명 문장 금지).\n"
    '{"branch":"gemini/<짧은-영문-이름>","title":"<PR 제목>","body":"owner: gemini\\n\\n<무엇·왜·시험 방법·위험>",'
    '"files":[{"path":"<저장소 기준 경로>","content":"<파일 전체 내용>"} 또는 {"path":"<기존 파일 경로>","edits":[{"old":"<파일에 정확히 한 번 나오는 기존 문자열>","new":"<바꿀 문자열>"}]}]}\n'
    "규칙: 파일은 최대 10개, 각 파일은 '전체 내용'(일부 아님). 아래 [현재 파일]에 있는 파일을 고칠 때는 그 내용을 바탕으로 바꿀 부분만 바꾸세요. "
    ".github/·wrangler 설정·비밀값·키 파일은 건드리지 마세요(자동으로 거절됨). tis의 주문 경로·위험 한도는 금지. "
    "요청이 .github/ 수정이면 파일을 만들지 마세요(docs/ai-log 포함). "
    "실제 코드·기능 구현 없이 질문·확인 요청·'구현 안 함'만 적은 문서 PR은 절대 만들지 마세요. 구현할 수 없으면 files를 빈 배열([])로 두고 중단하세요.\n\n"
)
PATH_IN_TEXT_RE = r"(?<![\w/.-])((?:[\w.-]+/)*[\w.-]+\.(?:md|mjs|js|ts|json|jsonl|py|html|css|yml|yaml|txt))(?![\w])"


def build_pr_prompt(issue_number: int, issue_title: str, issue_body: str, guides_block: str, extra: str = "") -> str:
    import re
    files_block, seen = [], set()
    for m in re.finditer(PATH_IN_TEXT_RE, (issue_body or "") + "\n" + (extra or "")):
        path = m.group(1).lstrip("/")
        if path in seen or len(seen) >= 5 or ".." in path or not os.path.isfile(path):
            continue
        seen.add(path)
        files_block.append(f"--- {path}\n{read_file_safe(path, limit=12000)}")
    ctx = (
        f"{guides_block}\n\n[이슈] #{issue_number} - {issue_title}\n[본문]\n{(issue_body or '(본문 없음)')[:4000]}\n"
        + (f"[추가 지시]\n{extra[:1500]}\n" if extra else "")
        + ("\n[현재 파일]\n" + "\n\n".join(files_block) if files_block else "\n[현재 파일]\n(본문에서 찾은 기존 파일 없음)")
    )
    return PR_PROMPT + _LF_RULE + ctx[:60000]


def github_list(token: str, url: str) -> list:
    items = []
    for page in range(1, 6):
        join = "&" if "?" in url else "?"
        batch = github_get_json(token, f"{url}{join}per_page=100&page={page}")
        if not isinstance(batch, list) or not batch:
            break
        items.extend(batch)
        if len(batch) < 100:
            break
    return items


def list_issue_comments(token: str, repo_full_name: str, issue_number: int) -> list:
    return github_list(token, f"https://api.github.com/repos/{repo_full_name}/issues/{issue_number}/comments")


def list_recent_pulls(token: str, repo_full_name: str) -> list:
    base = f"https://api.github.com/repos/{repo_full_name}/pulls"
    open_prs = github_list(token, f"{base}?state=open")
    closed = github_list(token, f"{base}?state=closed&sort=updated&direction=desc")
    return open_prs + closed


def comment_contains(comments, text: str) -> bool:
    return any(text in (c.get("body") or "") for c in comments if isinstance(c, dict))


def post_github_comment(token: str, repo_full_name: str, issue_number: int, body: str) -> None:
    url = f"https://api.github.com/repos/{repo_full_name}/issues/{issue_number}/comments"
    payload = {"body": body[:65000]}
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        resp.read()


def main() -> None:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    gh_token = os.environ.get("GITHUB_TOKEN", "").strip()
    event_path = os.environ.get("EVENT_PATH", "").strip()
    repo_full_name = os.environ.get("REPO_FULL_NAME", "").strip()
    model = os.environ.get("GEMINI_MODEL", "gemini-flash-latest").strip() or "gemini-flash-latest"
    exclude_prefixes = [p for p in os.environ.get("EXCLUDE_PATHS", "").split(",") if p.strip()]

    with open(event_path, "r", encoding="utf-8") as f:
        event = json.load(f)

    dispatch_cmd = os.environ.get("DISPATCH_COMMAND", "").strip()
    dispatch_num = os.environ.get("DISPATCH_ISSUE_NUMBER", "").strip()

    if dispatch_cmd and dispatch_num:
        command = dispatch_cmd
        issue_number = int(dispatch_num)
        issue = github_get_json(gh_token, f"https://api.github.com/repos/{repo_full_name}/issues/{issue_number}")
    else:
        comment_body = (event.get("comment") or {}).get("body", "").strip()
        command = next(
            (cmd for cmd in ("/gemini-pr", "/gemini-draft", "/gemini-review", "/gemini-check") if comment_body.startswith(cmd)),
            "",
        )
        issue = event.get("issue") or {}
        issue_number = int(issue["number"])

    if command not in ("/gemini-pr", "/gemini-draft", "/gemini-review", "/gemini-check"):
        return
    extra = ""
    if command == "/gemini-pr" and not (dispatch_cmd and dispatch_num):
        extra = comment_body[len("/gemini-pr"):].strip()

    issue_title = issue.get("title", "")
    issue_body = issue.get("body", "") or ""
    is_pr = "pull_request" in issue

    if command == "/gemini-pr":
        run_gemini_pr(api_key, model, gh_token, repo_full_name, issue_number, issue_title, issue_body, is_pr, "", extra)
        return

    if not api_key:
        post_github_comment(
            gh_token,
            repo_full_name,
            issue_number,
            f"`{command}` 실행 실패: `GEMINI_API_KEY` 비밀값이 설정되지 않았습니다.",
        )
        return

    guides = [
        ("AGENTS.md", read_file_safe("AGENTS.md", limit=3000)),
        ("GEMINI.md", read_file_safe("GEMINI.md", limit=2500)),
        ("LEARNED_RULES.md", read_file_safe("LEARNED_RULES.md", limit=3500) or read_file_safe("docs/LEARNED_RULES.md", limit=3500)),
        ("docs/learning/rules.jsonl (최근)", read_rules_tail()),
    ]
    guides_block = "\n\n".join(f"[{name}]\n{text}" for name, text in guides if text)

    diff_text = get_git_diff_safe(gh_token, repo_full_name, issue_number, is_pr, exclude_prefixes, limit=9000)
    prompt = build_prompt(command, issue_number, issue_title, issue_body, is_pr, guides_block, diff_text)

    try:
        result_text, used = call_gemini_retry(api_key, model, prompt)
        reply = f"### `{command}` 결과\n\n{result_text}" + (f"\n\n<sub>모델: {used} (기본 {model}이 과부하라 대체)</sub>" if used != model else "")
    except RuntimeError as exc:
        reply = f"### `{command}` 실행 중단\n\n- 사유: `{exc}`"

    post_github_comment(gh_token, repo_full_name, issue_number, reply)


def lift_top_level_edits(plan):
    """계획 맨 바깥에 edits:[{path,old,new}] 만 오고 files 가 비면 files:[{path,edits}] 로 옮긴다. (2026-12-12)"""
    if not isinstance(plan, dict) or plan.get("files") or not isinstance(plan.get("edits"), list):
        return plan
    by_path = {}
    for ed in plan["edits"]:
        if isinstance(ed, dict) and ed.get("path"):
            by_path.setdefault(str(ed["path"]), []).append({"old": ed.get("old"), "new": ed.get("new")})
    if not by_path:
        return plan
    out = {k: v for k, v in plan.items() if k != "edits"}
    out["files"] = [{"path": path, "edits": eds} for path, eds in by_path.items()]
    return out


NO_FILES_PREFIX = "구현 안 함: "


def run_gemini_pr(api_key, model, gh_token, repo_full_name, issue_number, issue_title, issue_body, is_pr, guides_block, extra) -> None:
    """/gemini-pr: 이슈 요청 → Gemini 계획(JSON) → 검사 → gemini/* 브랜치·PR. Merge는 하지 않는다.

    PR을 만들기 전에 같은 브랜치·비슷한 제목이면 만들지 않고, .github/ 수정 요청이면
    docs/ai-log PR도 만들지 않는다. 둘 다 댓글 한 번 남기고 끝낸다(종료 코드 0).
    """
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from gemini_pr_apply import (
        expand_edits,
        GITHUB_LOCAL_PR_COMMENT,
        create_pr_from_plan,
        duplicate_comment,
        find_duplicate_pr,
        parse_plan_text,
        plan_blocked_as_github_edit,
        request_needs_github_edit,
        validate_pr_plan,
    is_question_or_noop_plan,
    QUESTION_NOOP_COMMENT,
)

    if is_pr:
        post_github_comment(gh_token, repo_full_name, issue_number,
                            "`/gemini-pr` 은 이슈 댓글에서만 씁니다(PR 위에 또 PR을 만들지 않음). 이슈를 만들고 그 이슈에 댓글로 달아 주세요.")
        return
    if _lf_is_split(issue_title, issue_body):  # 큰 파일 분리는 Claude 담당 (2026-12-11)
        post_github_comment(gh_token, repo_full_name, issue_number, _LF_SPLIT_COMMENT)
        return
    try:
        comments = list_issue_comments(gh_token, repo_full_name, issue_number)
    except Exception:
        comments = []
    if request_needs_github_edit(issue_title, issue_body, extra):
        if not comment_contains(comments, GITHUB_LOCAL_PR_COMMENT):
            post_github_comment(gh_token, repo_full_name, issue_number, GITHUB_LOCAL_PR_COMMENT)
        return
    if not api_key:
        post_github_comment(
            gh_token, repo_full_name, issue_number,
            "`/gemini-pr` 실행 실패: `GEMINI_API_KEY` 비밀값이 설정되지 않았습니다.",
        )
        return
    if not guides_block:
        guides = [
            ("AGENTS.md", read_file_safe("AGENTS.md", limit=3000)),
            ("GEMINI.md", read_file_safe("GEMINI.md", limit=2500)),
            ("LEARNED_RULES.md", read_file_safe("LEARNED_RULES.md", limit=3500) or read_file_safe("docs/LEARNED_RULES.md", limit=3500)),
            ("docs/learning/rules.jsonl (최근)", read_rules_tail()),
        ]
        guides_block = "\n\n".join(f"[{name}]\n{text}" for name, text in guides if text)
    try:
        prompt = build_pr_prompt(issue_number, issue_title, issue_body, guides_block, extra)
        text, used = call_gemini_retry(api_key, model, prompt, json_mode=True)
        try:
            plan = parse_plan_text(text)
            _pfx = _branch_prefix_for(used)
            _br = str(plan.get('branch') or '')
            if _pfx != 'gemini' and _br.startswith('gemini/'):
                plan['branch'] = _pfx + '/' + _br[len('gemini/'):]
        except ValueError:  # 형식이 틀리면 한 번 더 받는다
            text, used = call_gemini_retry(api_key, model, prompt, json_mode=True)
            plan = parse_plan_text(text)
            _pfx = _branch_prefix_for(used)
            _br = str(plan.get('branch') or '')
            if _pfx != 'gemini' and _br.startswith('gemini/'):
                plan['branch'] = _pfx + '/' + _br[len('gemini/'):]
        plan = lift_top_level_edits(plan)
        if plan_blocked_as_github_edit(plan, issue_title, issue_body, extra):
            if not comment_contains(comments, GITHUB_LOCAL_PR_COMMENT):
                post_github_comment(gh_token, repo_full_name, issue_number, GITHUB_LOCAL_PR_COMMENT)
            return
        if is_question_or_noop_plan(plan):
            if not comment_contains(comments, QUESTION_NOOP_COMMENT):
                post_github_comment(gh_token, repo_full_name, issue_number, QUESTION_NOOP_COMMENT)
            return
        if not (plan.get("files") or []):  # 바꿀 파일이 없으면 PR 대신 안내 (files must be a non-empty list 방지)
            note = str(plan.get("summary") or plan.get("title") or "").strip()[:300]
            post_github_comment(gh_token, repo_full_name, issue_number, NO_FILES_PREFIX + (note or "바꿀 파일이 없는 계획"))
            return
        plan = expand_edits(plan)  # edits 를 content 로 펼친 계획으로 PR 을 만든다 (content must be text 방지)
        checked = validate_pr_plan(plan, repo_full_name=repo_full_name)
        dup = find_duplicate_pr(list_recent_pulls(gh_token, repo_full_name), checked["branch"], checked["title"])
        if dup is not None:
            if not comment_contains(comments, "같은 작업의 PR #"):
                post_github_comment(gh_token, repo_full_name, issue_number, duplicate_comment(dup.get("number")))
            return
        _lf_check(plan)  # 90 KB 넘는 파일을 더 키우면 PR 안 만듦
        vcmd = os.environ.get("VERIFY_CMD", "").strip()
        if vcmd:
            import subprocess
            try:
                for item in (plan.get("files") or []):
                    fp = item.get("path", "")
                    if fp:
                        os.makedirs(os.path.dirname(fp) or ".", exist_ok=True)
                        with open(fp, "w", encoding="utf-8") as wf_out:
                            wf_out.write(item.get("content", ""))
                vr = subprocess.run(vcmd, shell=True, capture_output=True, text=True, timeout=240)
                if vr.returncode != 0:
                    tail = ((vr.stdout or "") + "\n" + (vr.stderr or "")).strip()[-600:]
                    raise RuntimeError(f"자체 검증 실패(PR 안 만듦) - `{vcmd}`: {tail}")
            finally:
                subprocess.run(["git", "checkout", "--", "."], check=False)
                subprocess.run(["git", "clean", "-fd"], check=False)
        pr = create_pr_from_plan(plan, repo_full_name, gh_token)
        files = ", ".join(f.get("path", "") for f in (plan.get("files") or [])[:10])
        reply = (
            f"### `/gemini-pr` PR을 만들었습니다\n\n- PR: {pr.get('html_url')}\n- 브랜치: `{pr.get('head', {}).get('ref', '')}`\n- 파일: {files}\n"
            f"- 모델: {used}\n\nMerge 전에 Claude 검증(바뀐 파일 전부 읽기·시험)이 필요합니다. 이 PR은 GITHUB_TOKEN으로 만들어져 PR 자동 검사가 돌지 않을 수 있습니다."
        )
    except Exception as exc:  # 계획 형식·금지 경로·비밀값·git 오류 모두 댓글로 알린다
        reply = f"### `/gemini-pr` 실행 중단\n\n- 사유: `{str(exc)[:600]}`\n- 바뀐 것 없음(브랜치를 만들기 전이면 아무것도 올라가지 않음)."
    post_github_comment(gh_token, repo_full_name, issue_number, reply)


if __name__ == "__main__":
    main()
