import { describe, expect, it } from "vitest";
import {
  createAuthToken,
  getOAuthAuthorizeUrl,
  oauthAuthorizeUrlRoute,
  oauthCallbackRoute,
  verifyAuthRoute,
  verifyAuthToken,
} from "../src/auth-oauth.js";

describe("auth-oauth 모듈 테스트", () => {
  it("Google 및 GitHub 인가 URL을 올바르게 생성한다", () => {
    const googleUrl = getOAuthAuthorizeUrl("google", "my-client-id", "https://tis.internal/cb", "state123");
    expect(googleUrl).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    expect(googleUrl).toContain("client_id=my-client-id");
    expect(googleUrl).toContain("state=state123");

    const githubUrl = getOAuthAuthorizeUrl("github", "gh-client-id", "https://tis.internal/cb");
    expect(githubUrl).toContain("https://github.com/login/oauth/authorize");
    expect(githubUrl).toContain("client_id=gh-client-id");
  });

  it("지원하지 않는 OAuth provider 요청 시 에러를 발생시킨다", () => {
    expect(() => getOAuthAuthorizeUrl("unsupported", "client", "redirect")).toThrow("UNSUPPORTED_PROVIDER");
  });

  it("토큰 발급 및 서명 유효성 검증이 정상 동작한다", async () => {
    const secret = "test-secret-key-12345";
    const token = await createAuthToken({ userId: "user-42", provider: "google", email: "user42@gmail.com" }, secret, 300);
    expect(token.split(".").length).toBe(3);

    const verified = await verifyAuthToken(token, secret);
    expect(verified.valid).toBe(true);
    expect(verified.payload?.sub).toBe("user-42");
    expect(verified.payload?.provider).toBe("google");
    expect(verified.payload?.email).toBe("user42@gmail.com");
  });

  it("위조된 토큰이나 잘못된 시크릿 검증 시 실패한다", async () => {
    const token = await createAuthToken({ userId: "user-1", provider: "github" }, "secret-a");
    const verified = await verifyAuthToken(token, "wrong-secret");
    expect(verified.valid).toBe(false);
    expect(verified.error).toBe("INVALID_SIGNATURE");
  });

  it("만료된 토큰 검증 시 만료 에러를 반환한다", async () => {
    const secret = "exp-secret";
    // 0초 만료
    const token = await createAuthToken({ userId: "user-expired", provider: "google" }, secret, -10);
    const verified = await verifyAuthToken(token, secret);
    expect(verified.valid).toBe(false);
    expect(verified.error).toBe("TOKEN_EXPIRED");
  });

  it("라우트 핸들러들이 올바른 계약(orderPlaced=false)을 유지한다", async () => {
    const url = new URL("https://tis.internal/api/auth/oauth/url?provider=google&client_id=abc");
    const urlRes = oauthAuthorizeUrlRoute(url);
    expect(urlRes.ok).toBe(true);
    expect(urlRes.orderPlaced).toBe(false);

    const callbackRes = await oauthCallbackRoute({ provider: "google", code: "test-code-123" });
    expect(callbackRes.ok).toBe(true);
    expect(callbackRes.orderPlaced).toBe(false);
    expect(typeof callbackRes.token).toBe("string");

    const verifyRes = await verifyAuthRoute({ token: callbackRes.token });
    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.orderPlaced).toBe(false);
  });
});
