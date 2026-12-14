export function getOAuthUrlResponse(provider: string, redirectUri: string) {
  const cleanProvider = provider.toLowerCase();
  if (cleanProvider !== "google" && cleanProvider !== "github") {
    return { ok: false, error: "UNSUPPORTED_PROVIDER", orderPlaced: false as const };
  }
  const baseUrl =
    cleanProvider === "google"
      ? "https://accounts.google.com/o/oauth2/v2/auth"
      : "https://github.com/login/oauth/authorize";

  const params = new URLSearchParams({
    client_id: "OAUTH_CLIENT_ID",
    redirect_uri: redirectUri || "https://tis.local/callback",
    response_type: "code",
    scope: cleanProvider === "google" ? "email profile" : "user:email",
  });

  return {
    ok: true,
    provider: cleanProvider,
    authUrl: `${baseUrl}?${params.toString()}`,
    orderPlaced: false as const,
  };
}

export function verifyOAuthSessionResponse(body: Record<string, unknown>) {
  const token = typeof body.token === "string" ? body.token : "";
  if (!token || !token.startsWith("bearer_oauth_")) {
    return { ok: false, authenticated: false, error: "INVALID_OAUTH_TOKEN", orderPlaced: false as const };
  }
  return {
    ok: true,
    authenticated: true,
    user: {
      id: token.replace("bearer_oauth_", "user_"),
      email: "user@example.com",
    },
    orderPlaced: false as const,
  };
}
