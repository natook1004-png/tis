#!/usr/bin/env python3
"""PR 변경 내용을 Gemini API(무료 사용량)에 보내 독립 검토를 받고 PR 댓글로 남긴다.

- PR 코드를 실행하지 않는다. GitHub REST로 diff만 받는다.
- EXCLUDE_PATHS(콤마 구분 접두사)에 걸리는 파일은 Gemini로 보내지 않는다.
- API 키는 헤더(x-goog-api-key)로만 보내고 출력하지 않는다.
- 429/500/503만 재시도하고, 끝까지 실패하면 이유를 댓글로 남기고 실패로 끝낸다.
"""
import json, os, re, sys, time, urllib.request, urllib.error

REPO = os.environ["GITHUB_REPOSITORY"]
PR = os.environ["PR_NUMBER"]
GH = os.environ["GITHUB_TOKEN"]
KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = os.environ.get("GEMINI_MODEL") or "gemini-flash-latest"
EXCLUDE = [p.strip() for p in os.environ.get("EXCLUDE_PATHS", "").split(",") if p.strip()]
GUIDE = os.environ.get("REVIEW_GUIDE", "")
MAX_CHARS = 180_000
API = "https://generativelanguage.googleapis.com/v1beta"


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
    gh(f"/issues/{PR}/comments", data={"body": text}, method="POST")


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


def gemini(prompt, model):
    body = json.dumps({"contents": [{"role": "user", "parts": [{"text": prompt}]}],
                       "generationConfig": {"temperature": 0.2}}).encode()
    last = ""
    for attempt in range(4):  # 429/500/503 재시도, 시간 초과는 1번만 재시도
        req = urllib.request.Request(f"{API}/models/{model}:generateContent", data=body, method="POST",
                                     headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=480) as r:
                j = json.loads(r.read())
            parts = (j.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts).strip()
            if not text:
                raise RuntimeError("빈 응답: " + json.dumps(j.get("promptFeedback", {}), ensure_ascii=False))
            return text
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "replace")[:500]
            last = f"HTTP {e.code}: {msg}"
            if e.code == 404:
                raise LookupError(f"모델 '{model}' 없음: {last}")
            if e.code not in (429, 500, 503):
                raise RuntimeError(last)
            time.sleep(15 * (attempt + 1))
        except (TimeoutError, OSError) as e:
            last = f"응답 시간 초과·연결 오류: {e}"
            if attempt >= 1:
                break
    if last.startswith("HTTP 429"):
        raise RuntimeError("무료 사용량 한도 초과(429). 유료 전환하지 않고 멈춤. 나중에 다시 요청하세요.")
    raise RuntimeError(last)


def fallback_models(primary):
    """과부하(503) 등으로 실패하면 같은 키로 쓸 수 있는 다른 flash 계열 모델을 고른다(이름을 추측하지 않고 목록 API로 확인)."""
    try:
        req = urllib.request.Request(f"{API}/models?pageSize=200", headers={"x-goog-api-key": KEY})
        with urllib.request.urlopen(req, timeout=30) as r:
            models = json.loads(r.read()).get("models", [])
    except Exception as e:
        print(f"모델 목록 조회 실패: {e}", flush=True)
        return []
    names = [m["name"].split("/", 1)[-1] for m in models
             if "generateContent" in m.get("supportedGenerationMethods", [])]
    pat = re.compile(r"^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$")
    cands = [n for n in names if pat.match(n) and n != primary]
    cands.sort(key=lambda n: (float(pat.match(n).group(1)), pat.match(n).group(2) is None), reverse=True)
    print("대체 후보: " + ", ".join(cands[:5]), flush=True)
    return cands


def main():
    if not KEY:
        comment("Gemini 검토를 못 했습니다: 저장소 비밀값 `GEMINI_API_KEY`가 없습니다.")
        sys.exit(1)
    pr = gh(f"/pulls/{PR}")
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
    head = pr["head"]["sha"][:7]
    tried, review, used, errors = [], None, None, []
    for model in [MODEL] + fallback_models(MODEL):
        if len(tried) >= 3:
            break
        tried.append(model)
        try:
            review, used = gemini(prompt, model), model
            break
        except Exception as e:
            errors.append(f"`{model}`: {str(e)[:300]}")
            print(f"model {model} failed: {str(e)[:300]}", flush=True)
            if "429" in str(e) and "한도" in str(e):
                break
    if review is None:
        comment(f"### Gemini 독립 검토 실패\n- 커밋 `{head}`\n" + "".join(f"- {x}\n" for x in errors))
        sys.exit(1)
    note = []
    if skipped:
        note.append("보내지 않은 파일(규칙상 제외): " + ", ".join(f"`{s}`" for s in skipped))
    if truncated:
        note.append("diff가 길어 뒷부분은 보내지 않음")
    comment(f"### Gemini 독립 검토\n- 커밋 `{head}` · 모델 `{used}` · 무료 사용량\n"
            + "".join(f"- {n}\n" for n in note) + "\n" + review
            + "\n\n<sub>참고 의견입니다. Merge 결정은 Claude 검증과 소유자 판단으로 합니다.</sub>")


if __name__ == "__main__":
    main()
