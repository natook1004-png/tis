# python3 test/gemini_unified_expand.test.py — /gemini-pr 가 edits 계획을 펼친 뒤 PR 을 만드는지 (2026-12-12)
import json
import os
import sys
import tempfile
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", ".github", "scripts")))
import gemini_unified_task as u  # noqa: E402
import gemini_pr_apply as g  # noqa: E402

TIS = "natook1004-png/tis"


def run(plan_obj):
    comments, made = [], []

    def fake_create(plan, repo, token, *a, **k):
        made.append(plan)
        return {"html_url": "https://example.invalid/pr/1", "head": {"ref": plan.get("branch", "")}}

    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, "src"))
        with open(os.path.join(d, "src", "server.ts"), "w", encoding="utf-8") as f:
            f.write("export const a = 1;\n")
        cwd = os.getcwd()
        os.chdir(d)
        try:
            with mock.patch.object(u, "post_github_comment", lambda t, r, n, body: comments.append(body)), \
                 mock.patch.object(u, "call_gemini_retry", lambda *a, **k: (json.dumps(plan_obj), "gemini-test")), \
                 mock.patch.object(u, "list_issue_comments", lambda *a, **k: []), \
                 mock.patch.object(u, "list_recent_pulls", lambda *a, **k: []), \
                 mock.patch.object(g, "create_pr_from_plan", fake_create):
                u.run_gemini_pr("k", "m", "t", TIS, 1, "server 상수 바꾸기", "a 를 2로", False, "guide", "")
        finally:
            os.chdir(cwd)
    return comments, made


# 1. files[].edits 계획은 content 로 펼쳐진 뒤 PR 로 간다 (예전: content must be text: src/server.ts)
c, m = run({"branch": "gemini/a2", "title": "a 를 2로", "files": [{"path": "src/server.ts", "edits": [{"old": "a = 1", "new": "a = 2"}]}]})
assert len(m) == 1, c
assert m[0]["files"][0]["content"] == "export const a = 2;\n", m
assert "content must be text" not in " ".join(c)

# 2. 맨 바깥 edits 만 온 계획도 files 로 옮겨 처리
c, m = run({"branch": "gemini/a3", "title": "a 를 3으로", "edits": [{"path": "src/server.ts", "old": "a = 1", "new": "a = 3"}]})
assert len(m) == 1, c
assert m[0]["files"][0]["content"] == "export const a = 3;\n", m

# 3. 바꿀 파일이 없으면 PR 대신 안내 댓글 (예전: files must be a non-empty list)
c, m = run({"branch": "gemini/none", "title": "이미 반영됨", "files": []})
assert m == [], m
assert any(x.startswith(u.NO_FILES_PREFIX) for x in c), c
assert not any("files must be a non-empty list" in x for x in c), c

print("ok gemini_unified_expand")
