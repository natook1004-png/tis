# python3 test/gemini_review_once.test.py — 같은 head SHA 검토 댓글은 다시 달지 않는다
import os
import sys

os.environ.setdefault("GITHUB_REPOSITORY", "o/r")
os.environ.setdefault("PR_NUMBER", "8")
os.environ.setdefault("GITHUB_TOKEN", "tok")
os.environ.setdefault("EXCLUDE_PATHS", "")
os.environ.setdefault("REVIEW_GUIDE", "")
os.environ["GEMINI_API_KEY"] = "test-key"
os.environ.pop("GROQ_API_KEY", None)
os.environ.pop("CLOUDFLARE_AI_TOKEN", None)
os.environ.pop("CLOUDFLARE_ACCOUNT_ID", None)

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", ".github", "scripts")))
import gemini_review as r  # noqa: E402

SHA = "abc123def4567890abcdef1234567890abcdef12"
assert r.review_marker(SHA) == f"<!-- gemini-review sha={SHA} -->"
assert r.already_reviewed([{"body": "앞\n" + r.review_marker(SHA) + "\n"}], SHA)
assert not r.already_reviewed([{"body": r.review_marker("f" * 40)}], SHA)
assert not r.already_reviewed([], SHA)

posted = []
state = {"comments": []}


def fake_gh(path, accept="application/vnd.github+json", data=None, method="GET"):
    if method == "POST":
        posted.append(data["body"])
        state["comments"].append({"body": data["body"]})
        return None
    if "comments" in path:
        return list(state["comments"])
    if str(accept).endswith("diff"):
        return "diff --git a/README.md b/README.md\n+line\n"
    return {"title": "t", "body": "b", "head": {"sha": SHA}}


r.gh = fake_gh
r.call_gemini = lambda prompt: "검토 본문"
r.main()
assert len(posted) == 1
assert "검토 본문" in posted[0]
assert r.review_marker(SHA) in posted[0]
assert "test-key" not in posted[0]
r.main()
assert len(posted) == 1, "같은 SHA 댓글이 있으면 다시 달지 않는다"

state["comments"] = []
posted.clear()
r.call_gemini = lambda prompt: ""
try:
    r.main()
    raise AssertionError("빈 검토는 실패로 끝나야 함")
except SystemExit as exc:
    assert exc.code == 1
assert posted and r.review_marker(SHA) not in posted[0]

print("gemini_review_once.test.py OK")
