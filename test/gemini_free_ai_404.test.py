"""2026-12-11: OpenRouter 정한 모델 404 → 무료 모델 목록에서 다음, 실패 줄에 AI 이름, bad-json 이 마지막 사유."""
import io, json, os, sys, urllib.error
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".github", "scripts"))
import gemini_unified_task as g

# 1) OpenRouter 404 → 목록의 다음 무료 모델
calls = []
def compat(url, token, model, prompt, json_mode=False):
    calls.append(model)
    if model == g.OPENROUTER_MODEL:
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO(b""))
    return "ok"
g._call_free_openai_compat = compat
g._openrouter_free_models = lambda: [g.OPENROUTER_MODEL, "big/model:free"]
txt, used = g._call_openrouter("k", "p")
assert (txt, used) == ("ok", "openrouter:big/model:free") and calls == [g.OPENROUTER_MODEL, "big/model:free"], (txt, used, calls)

# 2) 순환: 실패 줄에 이름, bad-json 이 마지막 사유
for k in ("GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN", "GITHUB_MODELS_TOKEN", "GITHUB_TOKEN"):
    os.environ.pop(k, None)
os.environ["GROQ_API_KEY"] = "g"
os.environ["CEREBRAS_API_KEY"] = "c"
os.environ["GITHUB_RUN_NUMBER"] = "0"
g._RR_CALLS = 0
def groq_fail(url, token, model, prompt, json_mode=False):
    raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO(b""))
g._call_free_openai_compat = groq_fail
g._call_cerebras = lambda token, prompt, json_mode=False: ("not json", "cerebras:x")
buf = io.StringIO(); old = sys.stdout; sys.stdout = buf
try:
    g.call_gemini_retry("", "m", "p", json_mode=True)
    raise SystemExit("should fail")
except RuntimeError as e:
    sys.stdout = old
    assert "JSON" in str(e), e
finally:
    sys.stdout = old
out = buf.getvalue()
assert "provider=groq status=fail" in out and "provider=step" not in out, out
print("gemini_free_ai_404.test.py OK")
