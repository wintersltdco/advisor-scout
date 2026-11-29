import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "advisor_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12;
export const MIN_SECRET_LENGTH = 32;
export const MIN_PASSWORD_LENGTH = 12;

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;

export type AuthConfig = {
  secret: string;
  username: string;
  password: string;
};

export type SessionPayload = {
  v: 1;
  exp: number;
};

export function getAuthConfig(): AuthConfig | null {
  const secret = process.env.AUTH_SECRET ?? "";
  const username = process.env.AUTH_USERNAME ?? "";
  const password = process.env.AUTH_PASSWORD ?? "";
  if (secret.length < MIN_SECRET_LENGTH) return null;
  if (username.length < 1 || username.length > 200) return null;
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 500) return null;
  return { secret, username, password };
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function secretsEqual(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

export function credentialsMatch(
  providedUsername: string,
  providedPassword: string,
  expectedUsername: string,
  expectedPassword: string
): boolean {
  const usernameOk = secretsEqual(providedUsername, expectedUsername);
  const passwordOk = secretsEqual(providedPassword, expectedPassword);
  return usernameOk && passwordOk;
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function createSessionToken(secret: string, now = Date.now()): string {
  const payload: SessionPayload = {
    v: 1,
    exp: now + SESSION_TTL_SECONDS * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function readSessionToken(
  token: string | undefined,
  secret: string,
  now = Date.now()
): SessionPayload | null {
  if (!token || !secret) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = sign(body, secret);
  const actualBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as Partial<SessionPayload>;
    if (parsed.v !== 1 || typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp)) {
      return null;
    }
    if (parsed.exp <= now) return null;
    return { v: 1, exp: parsed.exp };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() === "https";
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

function originCandidates(request: Request): Set<string> {
  const candidates = new Set<string>();
  try {
    candidates.add(new URL(request.url).origin);
  } catch {
    // Ignore an unusable request URL and fall back to host headers.
  }

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto =
    forwardedProto ||
    ([...candidates][0]?.startsWith("https://") ? "https" : "http");
  for (const header of ["host", "x-forwarded-host"]) {
    const value = request.headers.get(header)?.split(",")[0]?.trim();
    if (value) candidates.add(`${proto}://${value}`);
  }
  return candidates;
}

export function isSameOrigin(request: Request): boolean {
  const candidates = originCandidates(request);
  if (candidates.size === 0) return false;
  const origin = request.headers.get("origin");
  if (origin) return candidates.has(origin);
  const referer = request.headers.get("referer");
  if (!referer) return false;
  try {
    return candidates.has(new URL(referer).origin);
  } catch {
    return false;
  }
}

export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return "/";
  }
  if (
    !decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    decoded.includes("://") ||
    decoded.includes("\0")
  ) {
    return "/";
  }

  try {
    const url = new URL(decoded, "http://local.invalid");
    if (url.origin !== "http://local.invalid") return "/";
    if (url.pathname === "/login" || url.pathname.startsWith("/login/")) return "/";
    if (url.pathname === "/api/auth" || url.pathname.startsWith("/api/auth/")) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || request.headers.get("x-real-ip") || "unknown";
  return candidate.slice(0, 200);
}

export function allowLoginAttempt(
  key: string,
  now = Date.now(),
  store: Map<string, number[]> = loginAttempts
): boolean {
  const recent = (store.get(key) ?? []).filter((at) => now - at < LOGIN_WINDOW_MS);
  if (recent.length >= LOGIN_MAX_ATTEMPTS) {
    store.set(key, recent);
    return false;
  }
  recent.push(now);
  store.set(key, recent);
  return true;
}

const loginAttempts = new Map<string, number[]>();

export function clearLoginAttempts(store: Map<string, number[]> = loginAttempts) {
  store.clear();
}
