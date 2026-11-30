# python3 tests/free_ai.test.py — 무료 AI 3단 Fallback 순서 시험(네트워크 없이)
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".github", "scripts"))
os.environ.update({"GROQ_API_KEY": "g", "CLOUDFLARE_ACCOUNT_ID": "a", "CLOUDFLARE_AI_TOKEN": "t"})
import importlib, free_ai as f
importlib.reload(f)
f.discover_gemini = lambda key, skip, limit=2: []  # 네트워크 없이
calls = []
def gem_fail(code):
    def fn(prompt, model):
        calls.append(model); raise RuntimeError(f"HTTP {code}: x")
    return fn
# 1) Gemini 첫 모델 성공
text, used, errs = f.review_chain("p", lambda p, m: "좋음", "k", "gemini-flash-latest")
assert text == "좋음" and used == "Google AI Studio gemini-flash-latest" and errs == []
# 2) Gemini 3개 모두 503 → Groq
calls.clear(); f.groq = lambda p: "groq 결과"
text, used, errs = f.review_chain("p", gem_fail(503), "k", "gemini-flash-latest")
assert calls == ["gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.0-flash"], calls
assert used.startswith("Groq ") and text == "groq 결과" and len(errs) == 3
assert "gpt" not in f.GROQ_MODEL.lower() and "openai" not in f.GROQ_MODEL.lower(), "OpenAI 계열 기본값 금지"
# 3) 401 이면 다른 Gemini 모델은 건너뛰고 Groq 실패 → Cloudflare
calls.clear()
def gfail(p): raise RuntimeError("HTTP 429: rate")
f.groq = gfail; f.cf_ai = lambda p: "cf 결과"
text, used, errs = f.review_chain("p", gem_fail(401), "k", "gemini-flash-latest")
assert calls == ["gemini-flash-latest"] and used.startswith("Cloudflare Workers AI @cf/meta/llama-3.3-70b") and text == "cf 결과"
# 4) 키 없음 → 바로 대체, 모두 실패하면 None
def cfail(p): raise RuntimeError("HTTP 500: x")
f.cf_ai = cfail
text, used, errs = f.review_chain("p", gem_fail(503), "", "gemini-flash-latest")
assert text is None and used is None and any("GEMINI_API_KEY 없음" in e for e in errs)
# 5) 입력 자르기·키는 오류 글에 안 남김
assert f._cut("a" * 30, 10).startswith("a" * 10) and "잘림" in f._cut("a" * 30, 10)
assert f.has_fallback()
# 6) 비밀값 없음 글에 빠진 이름
f.CF_TOKEN = ""
_, _, errs = f.review_chain("p", gem_fail(503), "", "gemini-flash-latest")
assert any("CLOUDFLARE_AI_TOKEN" in e and "CLOUDFLARE_ACCOUNT_ID" not in e for e in errs), errs
print("free_ai: OK")
