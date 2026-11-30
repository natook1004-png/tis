#!/usr/bin/env python3
"""무료 AI 3단 Fallback (2026-11-30 사장님 지시). 유료 전환·결제는 하지 않는다.

1순위 Google AI Studio 무료 모델: GEMINI_MODEL(기본 gemini-flash-latest) → gemini-2.5-flash-lite → gemini-2.0-flash
2순위 Groq 무료(GROQ_API_KEY): GROQ_MODEL(기본 llama-3.3-70b-versatile)
3순위 Cloudflare Workers AI 무료 사용량(CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN): @cf/meta/llama-3.3-70b-instruct-fp8-fast

- 키 값은 헤더로만 보내고 출력하지 않는다. 오류 글은 호출한 쪽 redact()로 가린 뒤 댓글에 쓴다.
- 2·3순위는 무료 등급의 입력 한도가 작아 프롬프트 앞부분만 보낸다(잘렸다고 표시).
- GPT·OpenAI 계열 모델은 기본값으로 쓰지 않는다(2026-11-02 결정). GROQ_MODEL 변수로만 바꿀 수 있다.
"""
import json, os, urllib.request, urllib.error

GEMINI_FALLBACKS = [m.strip() for m in os.environ.get("GEMINI_FALLBACK_MODELS", "gemini-2.5-flash-lite,gemini-2.0-flash").split(",") if m.strip()]
GROQ_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_MODEL = os.environ.get("GROQ_MODEL") or "llama-3.3-70b-versatile"
CF_ACCOUNT = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
CF_TOKEN = os.environ.get("CLOUDFLARE_AI_TOKEN", "")
CF_MODEL = os.environ.get("CF_AI_MODEL") or "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
GROQ_MAX = 24_000   # 무료 등급 분당 토큰 한도 안
CF_MAX = 20_000     # 문맥 길이 안
CUT_NOTE = "\n\n[무료 대체 모델 입력 한도 때문에 여기서 잘림. 잘린 부분은 '확인 필요'로 적을 것]"


def discover_gemini(key, skip, limit=2):
    """설정한 모델이 없거나(404 '새 사용자에게 제공 안 함') 한도일 때 쓸 수 있는 다른 flash 모델을 목록 API로 찾는다(이름을 추측하지 않음)."""
    try:
        req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", headers={"x-goog-api-key": key, "User-Agent": "younghak-ai-review/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            models = json.loads(r.read()).get("models", [])
    except Exception:
        return []
    import re
    pat = re.compile(r"^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$")
    names = [m["name"].split("/", 1)[-1] for m in models if "generateContent" in m.get("supportedGenerationMethods", [])]
    cands = [n for n in names if pat.match(n) and n not in skip]
    cands.sort(key=lambda n: (float(pat.match(n).group(1)), pat.match(n).group(2) is None), reverse=True)
    return cands[:limit]


def has_fallback():
    return bool(GROQ_KEY or (CF_ACCOUNT and CF_TOKEN))


def _post(url, headers, payload, timeout=180):
    # User-Agent 필수: 없으면 Groq(Cloudflare 앞단)가 403 error code 1010 으로 막는다(2026-11-30 첫 실행)
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), method="POST", headers={"Content-Type": "application/json", "User-Agent": "younghak-ai-review/1.0 (+github-actions)", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')[:300]}")
    except (TimeoutError, OSError) as e:
        raise RuntimeError(f"응답 시간 초과·연결 오류: {e}")


def _cut(prompt, n):
    return prompt if len(prompt) <= n else prompt[:n] + CUT_NOTE


def groq_models():
    """Groq 에서 지금 쓸 수 있는 글 모델(이름을 추측하지 않는다). OpenAI 계열·음성·안전 분류 모델은 뺀다."""
    req = urllib.request.Request("https://api.groq.com/openai/v1/models", headers={"Authorization": "Bearer " + GROQ_KEY, "User-Agent": "younghak-ai-review/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            ids = [m.get("id", "") for m in json.loads(r.read()).get("data", []) if m.get("active", True)]
    except Exception:
        return []
    bad = ("openai/", "gpt", "whisper", "guard", "tts", "playai", "prompt-guard", "distil")
    ok = [i for i in ids if i and not any(b in i.lower() for b in bad)]
    pref = ("llama-4", "llama-3.3-70b", "llama", "qwen", "kimi", "deepseek", "mistral", "gemma")
    return sorted(ok, key=lambda i: next((k for k, p in enumerate(pref) if p in i.lower()), len(pref)))


def groq(prompt):
    global GROQ_MODEL
    body = lambda m: {"model": m, "temperature": 0.2, "messages": [{"role": "user", "content": _cut(prompt, GROQ_MAX)}]}
    try:
        j = _post("https://api.groq.com/openai/v1/chat/completions", {"Authorization": "Bearer " + GROQ_KEY}, body(GROQ_MODEL))
    except RuntimeError as e:
        if "HTTP 404" not in str(e) and "model_not_found" not in str(e) and "decommissioned" not in str(e):
            raise
        alts = [m for m in groq_models() if m != GROQ_MODEL]
        if not alts:
            raise
        GROQ_MODEL = alts[0]  # 댓글에 실제로 쓴 모델 이름이 나가게
        j = _post("https://api.groq.com/openai/v1/chat/completions", {"Authorization": "Bearer " + GROQ_KEY}, body(GROQ_MODEL))
    text = (((j.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
    if not text:
        raise RuntimeError("빈 응답")
    return text


def cf_ai(prompt):
    j = _post(f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT}/ai/run/{CF_MODEL}", {"Authorization": "Bearer " + CF_TOKEN},
              {"messages": [{"role": "user", "content": _cut(prompt, CF_MAX)}], "max_tokens": 2048, "temperature": 0.2})
    if not j.get("success", True):
        raise RuntimeError("Workers AI 오류: " + json.dumps(j.get("errors", []), ensure_ascii=False)[:300])
    res = j.get("result") or {}
    text = str(res.get("response") or "").strip() if isinstance(res, dict) else ""
    if not text:
        raise RuntimeError("빈 응답")
    return text


def review_chain(prompt, gemini_fn, gemini_key, primary, redact=lambda s: s):
    """(글, '공급자 모델', 오류 목록). 셋 다 실패하면 글은 None."""
    errors = []
    if gemini_key:
        seen = []
        chain = [primary] + GEMINI_FALLBACKS
        chain += discover_gemini(gemini_key, chain)
        for model in chain:
            if model in seen:
                continue
            seen.append(model)
            try:
                return gemini_fn(prompt, model), f"Google AI Studio {model}", errors
            except Exception as e:
                msg = redact(f"`{model}`: {str(e)[:300]}")
                errors.append(msg)
                print(f"gemini {model} failed: {msg}", flush=True)
                if "HTTP 401" in str(e) or "HTTP 403" in str(e) or "429" in str(e):
                    break  # 키 거부·무료 한도면 다른 Gemini 모델도 같은 계정 한도 → 오래 기다리지 말고 Groq 로
    else:
        errors.append("Google AI Studio: GEMINI_API_KEY 없음")
    for name, ok, fn in (("Groq", bool(GROQ_KEY), groq), ("Cloudflare Workers AI", bool(CF_ACCOUNT and CF_TOKEN), cf_ai)):
        if not ok:
            miss = ["GROQ_API_KEY"] if name == "Groq" else [n for n, v in (("CLOUDFLARE_ACCOUNT_ID", CF_ACCOUNT), ("CLOUDFLARE_AI_TOKEN", CF_TOKEN)) if not v]
            errors.append(f"{name}: 비밀값 없음({', '.join(miss)}) — 저장소 Settings > Secrets and variables > Actions > Repository secrets 에 이 이름으로")
            continue
        try:
            text = fn(prompt)
            return text, f"{name} {GROQ_MODEL if name == 'Groq' else CF_MODEL}", errors
        except Exception as e:
            msg = redact(f"`{name} {GROQ_MODEL if name == 'Groq' else CF_MODEL}`: {str(e)[:300]}")
            errors.append(msg)
            print(f"{name} failed: {msg}", flush=True)
    return None, None, errors
