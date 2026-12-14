# python3 test/gemini_round_robin.test.py — 무료 AI 순환(2026-12-09)
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".github", "scripts"))
os.environ.update({"GROQ_API_KEY": "q", "OPENROUTER_API_KEY": "o", "CLOUDFLARE_ACCOUNT_ID": "a", "CLOUDFLARE_AI_TOKEN": "t", "GITHUB_TOKEN": "g"})
os.environ.pop("GITHUB_RUN_NUMBER", None)
import gemini_unified_task as g
g._call_gemini_retry_only = lambda k, m, p, j=False: ("gem", "gemini")
g._call_free_openai_compat = lambda url, tok, model, p, j=False: "x"
g._call_free_cf_ai = lambda a, t, p: "cf"
firsts = [g.call_gemini_retry("k", "m", "p")[1].split(":")[0] for _ in range(6)]
assert firsts == ["gemini", "groq", "openrouter", "workers-ai", "gemini", "groq"], firsts  # 2026-12-14 GitHub Models 서비스 종료로 제거
print("tis round robin ok")

# 깨진 JSON(json_mode)이면 다음 AI 로
g._RR_CALLS = 1
g._call_free_openai_compat = lambda url, tok, model, p, j=False: "{plan: 깨짐}" if "groq" in url else '{"title":"ok"}'
_t, _u = g.call_gemini_retry("k", "m", "p", json_mode=True)
assert _u.startswith("openrouter"), _u
print("bad json skip ok")
