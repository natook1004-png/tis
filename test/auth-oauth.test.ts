import { describe, expect, it } from "vitest";
import { getOAuthUrlResponse, verifyOAuthSessionResponse } from "../src/auth-oauth.js";

describe("OAuth & Security", () => {
  it("generates correct google oauth auth url", () => {
    const res = getOAuthUrlResponse("google", "https://tis.app/callback");
    expect(res.ok).toBe(true);
    expect(res.provider).toBe("google");
    expect(res.authUrl).toContain("accounts.google.com");
    expect(res.authUrl).toContain("redirect_uri=https%3A%2F%2Ftis.app%2Fcallback");
  });

  it("generates correct github oauth auth url", () => {
    const res = getOAuthUrlResponse("github", "https://tis.app/callback");
    expect(res.ok).toBe(true);
    expect(res.provider).toBe("github");
    expect(res.authUrl).toContain("github.com/login/oauth/authorize");
  });

  it("rejects unsupported providers", () => {
    const res = getOAuthUrlResponse("facebook", "https://tis.app/callback");
    expect(res.ok).toBe(false);
    expect(res.error).toBe("UNSUPPORTED_PROVIDER");
  });

  it("verifies valid oauth session token", () => {
    const res = verifyOAuthSessionResponse({ token: "bearer_oauth_12345" });
    expect(res.ok).toBe(true);
    expect(res.authenticated).toBe(true);
    expect(res.user?.id).toBe("user_12345");
  });

  it("fails on invalid oauth session token", () => {
    const res = verifyOAuthSessionResponse({ token: "invalid_token" });
    expect(res.ok).toBe(false);
    expect(res.authenticated).toBe(false);
  });
});
