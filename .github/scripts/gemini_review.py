#!/usr/bin/env python3
"""PR 변경 내용을 무료 제공자 사슬로 검토하고 PR 댓글로 남긴다.

순서 (비밀값이 있는 단계만, 오류·429·빈 응답이면 다음):
  1. Gemini        GEMINI_API_KEY
  2. Groq          GROQ_API_KEY
  3. Cloudflare    CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN

로그에는 제공자 이름만 찍는다. 키·계정 ID·응답 본문은 출력하지 않는다.
PR 코드는 실행하지 않고 GitHub REST로 diff만 읽는다.
EXCLUDE_PATHS(콤마 구분 접두사)에 걸리는 파일은 보내지 않는다.
유료 플랜·유료 서비스 티어는 요청하지 않는다.
"""
import json, os, re, sys, urllib.request, urllib.error

REPO = os.environ["GITHUB_REPOSITORY"]
PR = os.environ["PR_NUMBER"]
GH = os.environ["GITHUB_TOKEN"]
EXCLUDE = [p.strip() for p in os.environ.get("EXCLUDE_PATHS", "").split(",") if p.strip()]
GUIDE = os.environ.get("REVIEW_GUIDE", "")
MAX_CHARS = 180_000
TIMEOUT = 240
# Gemini 모델은 이 상수만 쓴다. 환경 변수로 다른 이름을 받지 않는다.
GEMINI_MODEL = "gemini-flash-latest"
# Groq 모델은 이 상수 한 곳. GROQ_MODEL 이 있으면 그 값만 쓴다.
GROQ_MODEL_DEFAULT = "qwen/qwen3.8-27b"
# 2026-11-30 카탈로그에서 확인한 텍스트 생성 모델.
# 무료 Neurons 한도 안에서 동작하고, 유료 플랜 전용 목록에 없다.
CF_MODEL = "@cf/google/gemma-4-26b-a4b-it"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
CF_URL = "https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{model}"


def gh(path, accept="application/vnd.github+json", data=None, method="GET"):
    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}{path}", method=method,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Authorization": f"Bearer {GH}", "Accept": accept,
                 "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "gemini-review"})
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read().decode("utf-8", "replace")
    return body if accept.endswith("diff") else json.loads(body or "null")


def comment(text):
    gh(f"/issues/{PR}/comments", data={"body": text[:65000]}, method="POST")


def list_comments():
    out = []
    for page in range(1, 6):
        batch = gh(f"/issues/{PR}/comments?per_page=100&page={page}")
        if not isinstance(batch, list) or not batch:
            break
        out.extend(item for item in batch if isinstance(item, dict))
        if len(batch) < 100:
            break
    return out


def review_marker(sha):
    return f"<!-- gemini-review sha={sha} -->"


def already_reviewed(comments, sha):
    if not sha:
        return False
    mark = review_marker(sha)
    return any(mark in (item.get("body") or "") for item in comments if isinstance(item, dict))


def split_diff(diff):
    kept, skipped = [], []
    for block in re.split(r"(?m)^(?=diff --git )", diff):
        if not block.strip():
            continue
        m = re.match(r"diff --git a/(\S+) b/(\S+)", block)
        path = m.group(2) if m else "?"
        if any(path == p.rstrip("/") or path.startswith(p) for p in EXCLUDE):
            skipped.append(path)
        else:
            kept.append(block)
    return "".join(kept), skipped


def post_json(url, payload, headers):
    """성공한 JSON만 돌려준다. 실패 본문·주소·상태는 남기지 않는다."""
    req = urllib.request.Request(
        url, data=json.dumps(payload).encode(), method="POST",
        headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            raw = r.read()
    except urllib.error.HTTPError as e:
        try:
            e.read()
        except Exception:
            pass
        return None
    except Exception:
        return None
    try:
        return json.loads(raw.decode("utf-8", "replace"))
    except Exception:
        return None


def gemini_text(payload):
    if not isinstance(payload, dict):
        return ""
    candidates = payload.get("candidates") or []
    if not candidates or not isinstance(candidates[0], dict):
        return ""
    parts = ((candidates[0].get("content") or {}).get("parts")) or []
    return "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()


def chat_text(payload):
    if not isinstance(payload, dict) or payload.get("success") is False:
        return ""
    node = payload.get("result") if isinstance(payload.get("result"), dict) else payload
    response = node.get("response")
    if isinstance(response, str) and response.strip():
        return response.strip()
    choices = node.get("choices") or []
    if not choices or not isinstance(choices[0], dict):
        return ""
    msg = choices[0].get("message") or {}
    if not isinstance(msg, dict):
        return ""
    content = msg.get("content")
    if isinstance(content, str) and content.strip():
        return content.strip()
    if isinstance(content, list):
        bits = []
        for part in content:
            if isinstance(part, str):
                bits.append(part)
            elif isinstance(part, dict) and isinstance(part.get("text"), str):
                bits.append(part["text"])
        joined = "".join(bits).strip()
        if joined:
            return joined
    for key in ("reasoning", "reasoning_content"):
        val = msg.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def groq_model():
    return os.environ.get("GROQ_MODEL", "").strip() or GROQ_MODEL_DEFAULT


def cloudflare_ready():
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    token = os.environ.get("CLOUDFLARE_AI_TOKEN", "").strip()
    return bool(token) and re.fullmatch(r"[A-Za-z0-9]{8,64}", account) is not None


def call_gemini(prompt):
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        return ""
    payload = post_json(
        GEMINI_URL.format(model=GEMINI_MODEL),
        {"contents": [{"role": "user", "parts": [{"text": prompt}]}],
         "generationConfig": {"temperature": 0.2}},
        {"x-goog-api-key": key})
    return gemini_text(payload)


def call_groq(prompt):
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not key:
        return ""
    payload = post_json(
        GROQ_URL,
        {"model": groq_model(),
         "messages": [{"role": "user", "content": prompt}],
         "temperature": 0.2,
         "max_tokens": 4096,
         "reasoning_effort": "none"},
        {"Authorization": f"Bearer {key}"})
    return chat_text(payload)


def call_openai_compat(url, key, model, prompt):
    payload = post_json(url, {"model": model, "messages": [{"role": "user", "content": prompt[:24000]}], "temperature": 0.2, "max_tokens": 4096},
                        {"Authorization": f"Bearer {key}"})
    return chat_text(payload)


def call_openrouter(prompt):
    """OpenRouter 무료(:free) 모델만 (2026-12-09)."""
    key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    return call_openai_compat("https://openrouter.ai/api/v1/chat/completions", key, "meta-llama/llama-3.3-70b-instruct:free", prompt) if key else ""


def call_github_models(prompt):
    key = (os.environ.get("GITHUB_MODELS_TOKEN", "") or os.environ.get("GITHUB_TOKEN", "")).strip()
    return call_openai_compat("https://models.github.ai/inference/chat/completions", key, "openai/gpt-4o-mini", prompt) if key else ""


def call_cloudflare(prompt):
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    token = os.environ.get("CLOUDFLARE_AI_TOKEN", "").strip()
    if not cloudflare_ready():
        return ""
    payload = post_json(
        CF_URL.format(account=account, model=CF_MODEL),
        {"messages": [{"role": "user", "content": prompt}],
         "temperature": 0.2, "max_tokens": 4096},
        {"Authorization": f"Bearer {token}"})
    return chat_text(payload)


def providers():
    steps = []
    if os.environ.get("GEMINI_API_KEY", "").strip():
        steps.append(("gemini", call_gemini))
    if os.environ.get("GROQ_API_KEY", "").strip():
        steps.append(("groq", call_groq))
    if os.environ.get("OPENROUTER_API_KEY", "").strip():
        steps.append(("openrouter", call_openrouter))
    if cloudflare_ready():
        steps.append(("cloudflare", call_cloudflare))
    if (os.environ.get("GITHUB_MODELS_TOKEN", "") or os.environ.get("GITHUB_TOKEN", "")).strip():
        steps.append(("github-models", call_github_models))
    # 2026-12-09 사장님: 쓸 때마다 시작 AI 순환 — GitHub 실행 번호마다 한 칸씩, 실패하면 다음
    if steps:
        k = int(os.environ.get("GITHUB_RUN_NUMBER", "0") or 0) % len(steps)
        steps = steps[k:] + steps[:k]
    return steps


def review_with_fallback(prompt):
    """(제공자 이름 또는 None, 검토 문장, 시도한 제공자 이름 목록)."""
    tried = []
    for name, fn in providers():
        tried.append(name)
        print(name, flush=True)
        try:
            text = fn(prompt)
        except Exception:
            continue
        if isinstance(text, str) and text.strip():
            return name, text.strip(), tried
    return None, "", tried


def main():
    pr = gh(f"/pulls/{PR}")
    sha = str((pr.get("head") or {}).get("sha") or "")
    if already_reviewed(list_comments(), sha):
        print("skip", flush=True)
        return
    diff = gh(f"/pulls/{PR}", accept="application/vnd.github.v3.diff")
    sent, skipped = split_diff(diff)
    truncated = len(sent) > MAX_CHARS
    sent = sent[:MAX_CHARS]
    guide = ""
    if GUIDE and os.path.exists(GUIDE):
        guide = open(GUIDE, encoding="utf-8").read()[:20_000]
    prompt = f"""당신은 이 저장소의 독립 코드 검토자입니다. 작성자는 다른 AI(Claude 등)입니다.
아래 PR 변경 내용(diff)을 검토하고 한국어로 짧고 구체적으로 답하세요.

검토 순서:
1. 버그·계산 오류·경계값(0, null, 빈 값, 날짜) 문제 — 파일명과 줄을 적을 것
2. 보안: 비밀값 노출, 외부 전송, 권한 우회, 주입 위험
3. 저장소 규칙 위반 (아래 규칙 참고)
4. 시험이 빠진 부분
5. 결론: "Merge 가능" / "고친 뒤 Merge" / "Merge 불가" 중 하나와 이유 한 줄

확실하지 않은 것은 "확인 필요"로 적고 추측으로 단정하지 마세요. 문제가 없으면 없다고 짧게 쓰세요.

[저장소 규칙]
{guide or '(없음)'}

[PR] #{PR} {pr.get('title','')}
{(pr.get('body') or '')[:3000]}

[diff{' — 길이 제한으로 뒷부분 잘림' if truncated else ''}]
{sent or '(보낼 변경 없음)'}
"""
    head = sha[:7]
    used, review, tried = review_with_fallback(prompt)
    if already_reviewed(list_comments(), sha):
        print("skip", flush=True)
        return
    if not review:
        lines = f"### 독립 검토 실패\n- 커밋 `{head}`\n"
        if not tried:
            lines += "- 설정된 제공자 비밀값이 없습니다.\n"
        else:
            lines += "".join(f"- {name}\n" for name in tried)
        comment(lines)
        sys.exit(1)
    note = []
    if skipped:
        note.append("보내지 않은 파일(규칙상 제외): " + ", ".join(f"`{s}`" for s in skipped))
    if truncated:
        note.append("diff가 길어 뒷부분은 보내지 않음")
    body = (f"### 독립 검토\n- 커밋 `{head}` · 제공자 `{used}` · 무료 사용량\n"
            + "".join(f"- {n}\n" for n in note) + "\n" + review
            + "\n\n<sub>참고 의견입니다. Merge 결정은 Claude 검증과 소유자 판단으로 합니다.</sub>")
    if sha:
        body = body.rstrip() + "\n" + review_marker(sha) + "\n"
    comment(body)


if __name__ == "__main__":
    main()
