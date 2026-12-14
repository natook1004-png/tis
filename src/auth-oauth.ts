function toBase64Url(str: string): string {
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): string {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  return atob(base64);
}

async function signHmacSha256(data: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  const bytes = new Uint8Array(signature);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return toBase64Url(binary);
}

export interface TokenPayload {
  sub: string;
  email?: string;
  provider: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
}

export function getOAuthAuthorizeUrl(provider: string, clientId: string, redirectUri: string, state?: string): string {
  const prov = provider.toLowerCase();
  if (prov === "google") {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      access_type: "online",
      ...(state ? { state } : {}),
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
  if (prov === "github") {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "read:user user:email",
      ...(state ? { state } : {}),
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }
  throw new Error(`UNSUPPORTED_PROVIDER: ${provider}`);
}

export async function createAuthToken(
  payload: { userId: string; provider: string; email?: string; [key: string]: unknown },
  secret: string = "tis-oauth-secret-seed",
  expiresInSec: number = 3600
): Promise<string> {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: TokenPayload = {
    sub: payload.userId,
    email: payload.email,
    provider: payload.provider,
    iat: now,
    exp: now + expiresInSec,
    ...payload,
  };
  const encHeader = toBase64Url(JSON.stringify(header));
  const encPayload = toBase64Url(JSON.stringify(fullPayload));
  const data = `${encHeader}.${encPayload}`;
  const sig = await signHmacSha256(data, secret);
  return `${data}.${sig}`;
}

export async function verifyAuthToken(
  token: string,
  secret: string = "tis-oauth-secret-seed"
): Promise<{ valid: boolean; payload?: TokenPayload; error?: string }> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return { valid: false, error: "MALFORMED_TOKEN" };
    const [encHeader, encPayload, sig] = parts;
    const data = `${encHeader}.${encPayload}`;
    const expectedSig = await signHmacSha256(data, secret);
    if (sig !== expectedSig) return { valid: false, error: "INVALID_SIGNATURE" };

    const payload = JSON.parse(fromBase64Url(encPayload)) as TokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return { valid: false, error: "TOKEN_EXPIRED", payload };
    }
    return { valid: true, payload };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "VERIFICATION_FAILED";
    return { valid: false, error: msg };
  }
}

export function oauthAuthorizeUrlRoute(url: URL) {
  const provider = (url.searchParams.get("provider") ?? "google").toLowerCase();
  const clientId = url.searchParams.get("clientId") ?? url.searchParams.get("client_id") ?? "tis-default-client";
  const redirectUri = url.searchParams.get("redirectUri") ?? url.searchParams.get("redirect_uri") ?? "https://tis.internal/oauth/callback";
  const state = url.searchParams.get("state") ?? undefined;

  try {
    const authUrl = getOAuthAuthorizeUrl(provider, clientId, redirectUri, state);
    return { ok: true, provider, url: authUrl, orderPlaced: false as const };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "OAUTH_URL_ERROR";
    return { ok: false, error: msg, orderPlaced: false as const };
  }
}

export async function oauthCallbackRoute(body: Record<string, unknown>, secret?: string) {
  const provider = String(body.provider ?? "google").toLowerCase();
  const code = body.code ? String(body.code) : null;
  const mockUser = body.mockUser && typeof body.mockUser === "object" ? (body.mockUser as Record<string, unknown>) : null;

  if (!code && !mockUser) {
    return { ok: false, error: "CODE_OR_USER_REQUIRED", orderPlaced: false as const };
  }

  const userId = String(mockUser?.id ?? mockUser?.sub ?? (code ? `oauth-user-${code.slice(0, 8)}` : "anonymous-user"));
  const email = mockUser?.email ? String(mockUser.email) : `${userId}@tis.internal`;

  const token = await createAuthToken(
    { userId, provider, email },
    secret ?? "tis-oauth-secret-seed"
  );

  return {
    ok: true,
    provider,
    token,
    user: { id: userId, email, provider },
    orderPlaced: false as const,
  };
}

export async function verifyAuthRoute(body: Record<string, unknown>, secret?: string) {
  const token = body.token ? String(body.token) : "";
  if (!token) return { ok: false, valid: false, error: "TOKEN_REQUIRED", orderPlaced: false as const };

  const result = await verifyAuthToken(token, secret ?? "tis-oauth-secret-seed");
  return {
    ok: result.valid,
    ...result,
    orderPlaced: false as const,
  };
}
