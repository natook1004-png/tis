# python3 tests/gemini_pr_apply.test.py — /gemini-pr 안전 규칙 시험 (Gemini 번들 시험을 넓힘)
import io
import json
import os
import subprocess
import sys
import tempfile
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", ".github", "scripts")))
import gemini_pr_apply as g  # noqa: E402

YA = "natook1004-png/younghak-ai"
TIS = "natook1004-png/tis"


def bad(plan, repo=YA):
    try:
        g.validate_pr_plan(plan, repo_full_name=repo)
    except ValueError:
        return
    raise AssertionError(f"막혀야 함: {plan}")


def one(path, content="x", branch="gemini/t"):
    return {"branch": branch, "files": [{"path": path, "content": content}]}


# 1. 정상 계획 · owner 머리말 · 경로 정리
ok = g.validate_pr_plan({"branch": "gemini/test-pr", "body": "설명", "files": [{"path": "./docs/ai-log/test.md", "content": "# ok"}]}, YA)
assert ok["files"][0]["path"] == "docs/ai-log/test.md"
assert ok["body"].startswith("owner: gemini")

# 2. 번들 원본 버그: lstrip("./") 가 ".github" 를 "github" 로 바꿔 막기를 빠져나가던 것
bad(one(".github/workflows/x.yml"))
bad(one("./.github/workflows/x.yml"))
bad(one("hq/.github/x.yml"))

# 3. 브랜치
for b in ["main", "gemini/", "gemini/../main", "feature/x", "gemini/a b", "gemini/x.lock", "gemini//x"]:
    bad(one("docs/a.md", branch=b))

# 4. 경로
for p in ["", "/etc/passwd", "../x.md", "docs/../../x", "a/./b.md", ".git/config", "wrangler.jsonc", "hq/wrangler.jsonc",
          "wrangler.toml", ".dev.vars", ".env", ".env.local", "config/client_secret.json", "certs/server.pem", "id.key"]:
    bad(one(p))

# 5. tis 주문 경로·위험 한도(소유자만) — 다른 저장소에서는 허용되는 이름도 tis에서는 막힘
for p in ["src/trading/order.ts", "src/trading/x/y.ts", "test/trading.test.ts", "test/crypto-paper.test.ts",
          "src/risk-limits.ts", "src/kill-switch.ts", "src/kiwoom-client.ts", "src/broker.ts"]:
    bad(one(p), TIS)
g.validate_pr_plan(one("src/analysis/screener.ts"), TIS)
g.validate_pr_plan(one("src/risk-limits.md"), YA)

# 6. 비밀값 모양
for c in ["AIza" + "0123456789abcdefghijKL", "ghp_" + "a" * 24, "github_pat_" + "b" * 24, "sk_live_" + "c" * 10,
          "-----BEGIN RSA PRIVATE KEY-----"]:
    bad(one("docs/a.md", c))

# 7. 개수·크기·중복·형식
bad({"branch": "gemini/t", "files": [{"path": f"d/{i}.md", "content": "x"} for i in range(11)]})
bad(one("docs/a.md", "x" * 100_001))
bad({"branch": "gemini/t", "files": [{"path": "a.md", "content": "1"}, {"path": "./a.md", "content": "2"}]})
bad({"branch": "gemini/t", "files": []})
bad({"branch": "gemini/t", "files": [{"path": "a.md", "content": 3}]})

# 8. Gemini 응답에서 JSON 꺼내기
plan = g.parse_plan_text('설명\n```json\n{"branch":"gemini/a","files":[{"path":"a.md","content":"}"}]}\n```')
assert plan["files"][0]["content"] == "}"
assert g.parse_plan_text('{"branch":"gemini/b","files":[]}')["branch"] == "gemini/b"
try:
    g.parse_plan_text("JSON 없음")
    raise AssertionError("JSON 아님은 실패해야 함")
except ValueError:
    pass

# 9. 실제 git으로 끝까지: 새 브랜치에 커밋·푸시, main은 그대로, PR API 호출 1번, 같은 브랜치 다시 만들기 거절
with tempfile.TemporaryDirectory() as tmp:
    remote, work = os.path.join(tmp, "remote.git"), os.path.join(tmp, "work")
    run = lambda *a, cwd=tmp: subprocess.run(list(a), cwd=cwd, check=True, capture_output=True, text=True).stdout
    run("git", "init", "-q", "--bare", "-b", "main", remote)
    run("git", "clone", "-q", remote, work)
    run("git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "init", cwd=work)
    run("git", "push", "-q", "origin", "HEAD:refs/heads/main", cwd=work)
    calls = []

    class Resp(io.BytesIO):
        def __enter__(self): return self
        def __exit__(self, *a): return False

    def fake_urlopen(req, timeout=0):
        calls.append(json.loads(req.data))
        assert req.full_url.endswith(f"/repos/{YA}/pulls")
        return Resp(json.dumps({"html_url": "https://github.com/x/pull/1", "head": {"ref": "gemini/e2e"}}).encode())

    with mock.patch.object(g.urllib.request, "urlopen", fake_urlopen):
        out = g.create_pr_from_plan({"branch": "gemini/e2e", "title": "시험", "files": [{"path": "docs/ai-log/e2e.md", "content": "# e2e\n"}]}, YA, "tok", base_dir=work)
    assert out["html_url"].endswith("/pull/1")
    assert calls == [{"title": "시험", "body": "owner: gemini\n\n", "head": "gemini/e2e", "base": "main"}]
    heads = run("git", "ls-remote", "--heads", remote)
    assert "refs/heads/gemini/e2e" in heads
    main_files = run("git", "ls-tree", "-r", "--name-only", "main", cwd=remote)
    assert "docs/ai-log/e2e.md" not in main_files, "main에는 아무것도 안 들어간다"
    author = run("git", "log", "-1", "--format=%an", "gemini/e2e", cwd=remote).strip()
    assert author == "gemini-bot"
    run("git", "checkout", "-q", "main", cwd=work)
    with mock.patch.object(g.urllib.request, "urlopen", fake_urlopen):
        try:
            g.create_pr_from_plan({"branch": "gemini/e2e", "files": [{"path": "docs/x.md", "content": "y"}]}, YA, "tok", base_dir=work)
            raise AssertionError("이미 있는 브랜치는 거절")
        except ValueError:
            pass
    assert len(calls) == 1

# 10. 작업 스크립트: 프롬프트에 본문 속 기존 파일 내용이 들어간다
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", ".github", "scripts")))
cwd = os.getcwd()
os.chdir(os.path.abspath(os.path.join(HERE, "..")))
try:
    import gemini_unified_task as t
    pr_prompt = t.build_pr_prompt(1, "제목", "AGENTS.md 의 문구를 고쳐 주세요. ../etc/passwd 도", "[규칙]")
    assert "--- AGENTS.md" in pr_prompt and "passwd" not in pr_prompt.split("[현재 파일]")[-1]
finally:
    os.chdir(cwd)

# 11. tis: 바뀐 줄에 owner-gate 단어가 있으면 거절, 기존 줄 그대로면 허용, 다른 저장소는 상관없음
with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, "src"))
    with open(os.path.join(tmp, "src", "index.ts"), "w", encoding="utf-8") as f:
        f.write("const mode = env.TRADING_MODE;\nexport {};\n")
    keep = g.validate_pr_plan(one("src/index.ts", "const mode = env.TRADING_MODE;\nexport {}; // 주석\n"), TIS)
    g.check_tis_owner_words(keep, tmp)
    for c in ["const x = env.RISK_MAX_DAILY_LOSS;", "await broker.submitOrder(o);", "if (env.KIWOOM_APP_KEY) {}"]:
        p = g.validate_pr_plan(one("src/index.ts", "const mode = env.TRADING_MODE;\n" + c + "\n"), TIS)
        try:
            g.check_tis_owner_words(p, tmp)
            raise AssertionError("tis 주문 단어는 거절: " + c)
        except ValueError:
            pass
    with mock.patch.object(g, "_git", side_effect=AssertionError("git까지 가면 안 됨")):
        try:
            g.create_pr_from_plan(one("src/new.ts", "submitOrder()"), TIS, "tok", base_dir=tmp)
            raise AssertionError("create_pr_from_plan도 거절")
        except ValueError:
            pass

# 12. 제목 정규화 · 같은 PR 판정 (열린 브랜치, 비슷한 제목, 24시간 안 머지)
from datetime import datetime, timezone

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
assert g.normalize_title("[TIS] Hello, World!") == g.normalize_title("hello world")
assert g.normalize_title("foo-bar") == g.normalize_title("foo   bar")
assert g.titles_similar("[TIS] Hello, World!", "hello world")
assert not g.titles_similar("", "hello")
assert not g.titles_similar("고양이 사진 정리", "주문 한도 문서")
near_a, near_b = "무료 검토 대체 사슬을 넣는다", "무료 검토 대체 사슬을 넣다"
assert g.titles_similar(near_a, near_b)
assert __import__("difflib").SequenceMatcher(None, g.normalize_title(near_a), g.normalize_title(near_b)).ratio() >= 0.85

def pr(number, title, state="open", branch="gemini/other", merged_at=None):
    return {"number": number, "title": title, "state": state, "head": {"ref": branch}, "merged_at": merged_at}

assert g.find_duplicate_pr([pr(4, "다른 제목", branch="gemini/same")], "gemini/same", "완전 다른 제목", NOW)["number"] == 4
assert g.find_duplicate_pr([pr(5, "[TIS] Hello, World!", branch="gemini/zzz")], "gemini/new", "hello world", NOW)["number"] == 5
assert g.find_duplicate_pr(
    [pr(6, "무료 검토 대체 사슬을 넣는다", state="closed", merged_at="2026-11-30T10:00:00Z")],
    "gemini/new", near_b, NOW,
)["number"] == 6
assert g.find_duplicate_pr(
    [pr(7, "무료 검토 대체 사슬을 넣는다", state="closed", merged_at="2026-11-29T10:00:00Z")],
    "gemini/new", near_b, NOW,
) is None
assert g.find_duplicate_pr(
    [pr(8, "무료 검토 대체 사슬을 넣는다", state="closed", merged_at=None)],
    "gemini/new", near_b, NOW,
) is None
assert g.find_duplicate_pr([pr(9, "다른 일", branch="gemini/else")], "gemini/new", "문서 오타", NOW) is None

# 13. .github/ 요청은 docs/ai-log PR을 만들지 않는다
assert g.request_needs_github_edit("워크플로", ".github/workflows/gemini-review.yml 을 고쳐 주세요")
assert not g.request_needs_github_edit("docs/readme.md 오타", "not.github.com 링크")
assert g.plan_blocked_as_github_edit(
    {"files": [{"path": "docs/ai-log/q.md", "content": "x"}]},
    ".github/workflows/a.yml 수정",
)
assert g.plan_blocked_as_github_edit({"files": [{"path": ".github/workflows/a.yml", "content": "x"}]}, "제목")
assert not g.plan_blocked_as_github_edit({"files": [{"path": "docs/ai-log/q.md", "content": "x"}]}, "질문만")
assert g.GITHUB_LOCAL_PR_COMMENT == "`.github/` 수정은 로컬 직접 PR 필요"

# 14. run_gemini_pr: .github 이면 모델·PR 없이 댓글 한 번, 이미 있으면 또 달지 않음
import gemini_unified_task as task

posted = []

def record_comment(token, repo, number, body):
    posted.append(body)

with mock.patch.object(task, "post_github_comment", record_comment), \
     mock.patch.object(task, "list_issue_comments", return_value=[]), \
     mock.patch.object(task, "call_gemini_retry", side_effect=AssertionError("모델을 부르면 안 됨")), \
     mock.patch.object(g, "create_pr_from_plan", side_effect=AssertionError("PR을 만들면 안 됨")):
    task.run_gemini_pr("", "m", "tok", TIS, 3, "워크플로", ".github/workflows/x.yml 수정", False, "", "")
assert posted == [g.GITHUB_LOCAL_PR_COMMENT]
posted.clear()
with mock.patch.object(task, "post_github_comment", record_comment), \
     mock.patch.object(task, "list_issue_comments", return_value=[{"body": g.GITHUB_LOCAL_PR_COMMENT}]), \
     mock.patch.object(task, "call_gemini_retry", side_effect=AssertionError("모델을 부르면 안 됨")):
    task.run_gemini_pr("", "m", "tok", TIS, 3, "워크플로", ".github/ 수정", False, "", "")
assert posted == []

# 15. 같은 브랜치의 열린 PR이 있으면 만들지 않고 번호만 한 번 알린다
plan_text = json.dumps({"branch": "gemini/dup", "title": "문서 고침", "files": [{"path": "docs/a.md", "content": "hi"}]})
created = []
with mock.patch.object(task, "post_github_comment", record_comment), \
     mock.patch.object(task, "list_issue_comments", return_value=[]), \
     mock.patch.object(task, "list_recent_pulls", return_value=[pr(12, "다른 제목", branch="gemini/dup")]), \
     mock.patch.object(task, "call_gemini_retry", return_value=(plan_text, "gemini-flash-latest")), \
     mock.patch.object(g, "create_pr_from_plan", side_effect=AssertionError("PR을 만들면 안 됨")):
    task.run_gemini_pr("key", "m", "tok", YA, 4, "문서", "오타를 고쳐 주세요", False, "[규칙]", "")
assert posted == [g.duplicate_comment(12)]
posted.clear()
with mock.patch.object(task, "post_github_comment", record_comment), \
     mock.patch.object(task, "list_issue_comments", return_value=[{"body": g.duplicate_comment(12)}]), \
     mock.patch.object(task, "list_recent_pulls", return_value=[pr(12, "다른 제목", branch="gemini/dup")]), \
     mock.patch.object(task, "call_gemini_retry", return_value=(plan_text, "gemini-flash-latest")), \
     mock.patch.object(g, "create_pr_from_plan", side_effect=AssertionError("PR을 만들면 안 됨")):
    task.run_gemini_pr("key", "m", "tok", YA, 4, "문서", "오타를 고쳐 주세요", False, "[규칙]", "")
assert posted == []

# 16. 요청 문장에 .github/ 가 없어도 계획이 .github/ 를 고치면 ai-log·PR을 만들지 않는다
github_plan = json.dumps({"branch": "gemini/gh", "title": "workflow", "files": [{"path": ".github/workflows/a.yml", "content": "name: x\n"}]})
posted.clear()
with mock.patch.object(task, "post_github_comment", record_comment), \
     mock.patch.object(task, "list_issue_comments", return_value=[]), \
     mock.patch.object(task, "call_gemini_retry", return_value=(github_plan, "gemini-flash-latest")), \
     mock.patch.object(g, "create_pr_from_plan", side_effect=AssertionError("PR을 만들면 안 됨")):
    task.run_gemini_pr("key", "m", "tok", YA, 5, "제목", "파일을 고쳐 주세요", False, "[규칙]", "")
assert posted == [g.GITHUB_LOCAL_PR_COMMENT]

# 17. 겹치는 PR이 없으면 기존처럼 PR을 만든다
with mock.patch.object(task, "post_github_comment", record_comment), \
     mock.patch.object(task, "list_issue_comments", return_value=[]), \
     mock.patch.object(task, "list_recent_pulls", return_value=[]), \
     mock.patch.object(task, "call_gemini_retry", return_value=(plan_text, "gemini-flash-latest")), \
     mock.patch.object(g, "create_pr_from_plan", return_value={"html_url": "https://example/pull/3", "head": {"ref": "gemini/dup"}}):
    task.run_gemini_pr("key", "m", "tok", YA, 4, "문서", "오타를 고쳐 주세요", False, "[규칙]", "")
assert any("https://example/pull/3" in body for body in posted)

# 18. 모의투자 기간(paper + AUTO_DEPLOY=on): 위험 한도·주문 함수 단어는 통과, 실주문 무장·실거래 확인·키는 계속 거절, 스위치 파일 경로는 언제나 거절
with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, "src"))
    with open(os.path.join(tmp, "wrangler.jsonc"), "w", encoding="utf-8") as f:
        f.write('{ "vars": { "TRADING_MODE": "paper" } }\n')
    with open(os.path.join(tmp, "AUTO_DEPLOY"), "w", encoding="utf-8") as f:
        f.write("on\n")
    assert g.tis_paper_mode(tmp)
    for c in ["const x = env.RISK_MAX_DAILY_LOSS;", "await broker.submitOrder(o);", "const m = env.TRADING_MODE;"]:
        g.check_tis_owner_words(g.validate_pr_plan(one("src/a.ts", c + "\n"), TIS), tmp)
    for c in ["if (env.KIWOOM_APP_KEY) {}", "const b = armedBroker(env);", "env.LIVE_TRADING_CONFIRM", "env.TIS_TRADE_KEY"]:
        try:
            g.check_tis_owner_words(g.validate_pr_plan(one("src/a.ts", c + "\n"), TIS), tmp)
            raise AssertionError("모의투자여도 거절: " + c)
        except ValueError:
            pass
    for path in ["AUTO_DEPLOY", "scripts/auto-deploy-guard.mjs", "src/trading/x.ts"]:
        try:
            g.validate_pr_plan(one(path, "off\n"), TIS)
            raise AssertionError("경로 거절: " + path)
        except ValueError:
            pass
    # 현금 입금(AUTO_DEPLOY=off) 또는 live 면 예전처럼 모두 거절
    with open(os.path.join(tmp, "AUTO_DEPLOY"), "w", encoding="utf-8") as f:
        f.write("off\n")
    assert not g.tis_paper_mode(tmp)
    try:
        g.check_tis_owner_words(g.validate_pr_plan(one("src/a.ts", "env.RISK_MAX_X\n"), TIS), tmp)
        raise AssertionError("AUTO_DEPLOY=off 면 거절")
    except ValueError:
        pass
    with open(os.path.join(tmp, "AUTO_DEPLOY"), "w", encoding="utf-8") as f:
        f.write("on\n")
    with open(os.path.join(tmp, "wrangler.jsonc"), "w", encoding="utf-8") as f:
        f.write('{ "vars": { "TRADING_MODE": "live" } }\n')
    assert not g.tis_paper_mode(tmp)

print("gemini_pr_apply.test.py OK")


# 2026-12-10: 기존 파일을 크게 줄이는 계획은 막는다(#89 server.ts 사고)
import os as _o, tempfile as _t
_d = _t.mkdtemp()
_o.makedirs(_o.path.join(_d, "src"))
open(_o.path.join(_d, "src", "big.ts"), "w").write("\n".join(f"line{i}" for i in range(100)))
try:
    g.check_no_big_shrink({"files": [{"path": "src/big.ts", "content": "\n".join("x" for _ in range(50))}]}, _d)
    raise SystemExit("shrink should fail")
except ValueError as e:
    assert "shrink" in str(e)
g.check_no_big_shrink({"files": [{"path": "src/big.ts", "content": "\n".join("x" for _ in range(90))}]}, _d)
print("shrink guard ok")
