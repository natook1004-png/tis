import json
import os
import subprocess
import urllib.error
import urllib.request

MAX_CONTEXT_CHARS = 24000


def read_file_safe(path: str, limit: int = 6000) -> str:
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


def get_pr_diff_from_api(
    token: str,
    repo_full_name: str,
    pr_number: int,
    limit: int = 12000,
) -> str:
    url = f"https://api.github.com/repos/{repo_full_name}/pulls/{pr_number}/files?per_page=30"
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
        files = json.loads(resp.read().decode("utf-8"))

    if not files:
        return "(PR 변경 파일 없음)"

    chunks = []
    total_len = 0
    for item in files:
        filename = item.get("filename", "")
        status = item.get("status", "")
        additions = item.get("additions", 0)
        deletions = item.get("deletions", 0)
        patch = item.get("patch") or "(바이너리 또는 diff 미제공)"
        block = f"### {filename} ({status}, +{additions}/-{deletions})\n```diff\n{patch}\n```"
        if total_len + len(block) > limit:
            remaining = max(0, limit - total_len)
            if remaining > 100:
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
    limit: int = 12000,
) -> str:
    if is_pr and token and repo_full_name:
        try:
            return get_pr_diff_from_api(token, repo_full_name, issue_number, limit=limit)
        except Exception:
            pass

    try:
        proc = subprocess.run(
            ["git", "diff", "HEAD~1", "HEAD"],
            capture_output=True,
            text=True,
            check=False,
        )
        diff = proc.stdout.strip()
        if not diff:
            proc = subprocess.run(
                ["git", "status", "--short"],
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
    issue_title: str,
    issue_body: str,
    is_pr: bool,
    gemini_md: str,
    diff_text: str,
) -> str:
    task_guide = {
        "/gemini-draft": (
            "이슈와 저장소 규칙을 바탕으로 작업 초안을 작성하세요.\n"
            "반드시 아래 항목을 포함하세요:\n"
            "1. 바꿀 위치(파일/모듈)\n"
            "2. 코드 초안\n"
            "3. 시험 방법\n"
            "4. 위험 요소 및 주의점"
        ),
        "/gemini-review": (
            "변경 사항(diff/상태)과 저장소 규칙을 기준으로 코드 리뷰를 작성하세요.\n"
            "반드시 심각도(높음/중간/낮음)와 고칠 코드 예시를 포함하세요."
        ),
        "/gemini-check": (
            "본문과 변경 사항 속 숫자, 분석 자료, 주장, 출처를 점검하세요.\n"
            "출처 불명확 항목, 계산 검증 포인트, 과장 표현을 짚어주세요."
        ),
    }[command]

    context_block = (
        f"[GEMINI.md]\n{gemini_md or '(GEMINI.md 없음)'}\n\n"
        f"[대상 구분]\n{'Pull Request' if is_pr else 'Issue'} - #{issue_title}\n"
        f"[본문]\n{(issue_body or '(본문 없음)')[:4000]}\n\n"
        f"[최근 변경/상태]\n{diff_text}"
    )

    if len(context_block) > MAX_CONTEXT_CHARS:
        context_block = context_block[:MAX_CONTEXT_CHARS] + "\n... (전체 문맥 길이 제한 적용)"

    return (
        f"명령: {command}\n"
        f"{task_guide}\n\n"
        f"추측으로 파일 경로·테스트 결과·출처를 지어내지 말고, 불확실한 부분은 명시하세요.\n\n"
        f"{context_block}"
    )


def call_gemini(api_key: str, model: str, prompt: str) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2},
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
        with urllib.request.urlopen(req, timeout=45) as resp:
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


def post_github_comment(
    token: str,
    repo_full_name: str,
    issue_number: int,
    body: str,
) -> None:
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
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip()

    with open(event_path, "r", encoding="utf-8") as f:
        event = json.load(f)

    comment_body = (event.get("comment") or {}).get("body", "").strip()
    command = next(
        (cmd for cmd in ("/gemini-draft", "/gemini-review", "/gemini-check") if comment_body.startswith(cmd)),
        "",
    )

    issue = event.get("issue") or {}
    issue_number = int(issue["number"])
    issue_title = issue.get("title", "")
    issue_body = issue.get("body", "") or ""
    is_pr = "pull_request" in issue

    if not command:
        return

    if not api_key:
        post_github_comment(
            gh_token,
            repo_full_name,
            issue_number,
            f"`{command}` 실행 실패: `GEMINI_API_KEY` 비밀값이 설정되지 않았습니다.",
        )
        return

    gemini_md = read_file_safe("GEMINI.md", limit=6000)
    diff_text = get_git_diff_safe(
        gh_token,
        repo_full_name,
        issue_number,
        is_pr,
        limit=12000,
    )
    prompt = build_prompt(command, issue_title, issue_body, is_pr, gemini_md, diff_text)

    try:
        result_text = call_gemini(api_key, model, prompt)
        reply = f"### `{command}` 결과\n\n{result_text}"
    except RuntimeError as exc:
        reply = (
            f"### `{command}` 실행 중단\n\n"
            f"한도 초과 또는 API 오류가 발생했습니다.\n\n"
            f"- 사유: `{exc}`"
        )

    post_github_comment(gh_token, repo_full_name, issue_number, reply)


if __name__ == "__main__":
    main()
