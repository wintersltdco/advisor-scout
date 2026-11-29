import { describe, expect, it } from "vitest";
import {
  allowLoginAttempt,
  clearLoginAttempts,
  createSessionToken,
  credentialsMatch,
  getAuthConfig,
  isSameOrigin,
  MIN_PASSWORD_LENGTH,
  MIN_SECRET_LENGTH,
  readSessionToken,
  requestIsHttps,
  safeNextPath,
  SESSION_TTL_SECONDS,
} from "./session";

const SECRET = "s".repeat(MIN_SECRET_LENGTH);
const USERNAME = "test-only-user";
const PASSWORD = "test-only-password";

describe("session tokens", () => {
  it("accepts a token it just signed", () => {
    const now = 1_700_000_000_000;
    const token = createSessionToken(SECRET, now);
    const session = readSessionToken(token, SECRET, now + 1000);
    expect(session).toEqual({
      v: 1,
      exp: now + SESSION_TTL_SECONDS * 1000,
    });
  });

  it("rejects a tampered payload, a bad signature, and the wrong secret", () => {
    const token = createSessionToken(SECRET, 1_700_000_000_000);
    const [body, signature] = token.split(".");
    const flipped =
      signature.slice(0, -1) + (signature.endsWith("a") ? "b" : "a");
    expect(readSessionToken(`${body}x.${signature}`, SECRET)).toBeNull();
    expect(readSessionToken(`${body}.${flipped}`, SECRET)).toBeNull();
    expect(readSessionToken(token, `${SECRET}x`)).toBeNull();
    expect(readSessionToken(undefined, SECRET)).toBeNull();
    expect(readSessionToken("not-a-token", SECRET)).toBeNull();
  });

  it("rejects an expired token", () => {
    const now = 1_700_000_000_000;
    const token = createSessionToken(SECRET, now);
    expect(
      readSessionToken(token, SECRET, now + SESSION_TTL_SECONDS * 1000)
    ).toBeNull();
  });
});

describe("credentials", () => {
  it("matches only the expected username and password", () => {
    expect(credentialsMatch(USERNAME, PASSWORD, USERNAME, PASSWORD)).toBe(true);
    expect(credentialsMatch("other-user", PASSWORD, USERNAME, PASSWORD)).toBe(false);
    expect(credentialsMatch(USERNAME, "wrong-password", USERNAME, PASSWORD)).toBe(false);
    expect(credentialsMatch("short", "x", USERNAME, PASSWORD)).toBe(false);
  });

  it("requires a long secret and password before sign-in is configured", () => {
    const previous = {
      secret: process.env.AUTH_SECRET,
      username: process.env.AUTH_USERNAME,
      password: process.env.AUTH_PASSWORD,
    };
    process.env.AUTH_SECRET = SECRET;
    process.env.AUTH_USERNAME = USERNAME;
    process.env.AUTH_PASSWORD = PASSWORD;
    expect(getAuthConfig()).toEqual({
      secret: SECRET,
      username: USERNAME,
      password: PASSWORD,
    });

    process.env.AUTH_SECRET = "s".repeat(MIN_SECRET_LENGTH - 1);
    expect(getAuthConfig()).toBeNull();
    process.env.AUTH_SECRET = SECRET;
    process.env.AUTH_PASSWORD = "p".repeat(MIN_PASSWORD_LENGTH - 1);
    expect(getAuthConfig()).toBeNull();
    delete process.env.AUTH_USERNAME;
    expect(getAuthConfig()).toBeNull();

    if (previous.secret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previous.secret;
    if (previous.username === undefined) delete process.env.AUTH_USERNAME;
    else process.env.AUTH_USERNAME = previous.username;
    if (previous.password === undefined) delete process.env.AUTH_PASSWORD;
    else process.env.AUTH_PASSWORD = previous.password;
  });
});

describe("safeNextPath", () => {
  it("keeps in-app paths and drops off-site targets", () => {
    expect(safeNextPath("/search")).toBe("/search");
    expect(safeNextPath("/leads?status=new")).toBe("/leads?status=new");
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("https://example.com")).toBe("/");
    expect(safeNextPath("//example.com")).toBe("/");
    expect(safeNextPath("/\\example.com")).toBe("/");
    expect(safeNextPath("%2F%2Fexample.com")).toBe("/");
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/api/auth/login")).toBe("/");
  });
});

describe("login attempts", () => {
  it("locks a key after the attempt budget is spent", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 8; i += 1) {
      expect(allowLoginAttempt("203.0.113.5", 1_000, store)).toBe(true);
    }
    expect(allowLoginAttempt("203.0.113.5", 1_000, store)).toBe(false);
    expect(allowLoginAttempt("203.0.113.6", 1_000, store)).toBe(true);
    clearLoginAttempts(store);
    expect(allowLoginAttempt("203.0.113.5", 1_000, store)).toBe(true);
  });
});

describe("requestIsHttps", () => {
  it("follows the forwarded protocol and otherwise the request URL", () => {
    expect(
      requestIsHttps(
        new Request("http://localhost/api/auth/login", {
          headers: { "x-forwarded-proto": "https" },
        })
      )
    ).toBe(true);
    expect(requestIsHttps(new Request("http://localhost/api/auth/login"))).toBe(false);
  });
});

describe("isSameOrigin", () => {
  it("accepts a matching Origin and rejects a foreign one", () => {
    const request = new Request("http://localhost:3000/api/auth/login", {
      headers: { origin: "http://localhost:3000" },
    });
    expect(isSameOrigin(request)).toBe(true);
    const foreign = new Request("http://localhost:3000/api/auth/login", {
      headers: { origin: "https://example.com" },
    });
    expect(isSameOrigin(foreign)).toBe(false);
    const aliasedHost = new Request("http://localhost:3456/api/auth/login", {
      headers: { origin: "http://127.0.0.1:3456", host: "127.0.0.1:3456" },
    });
    expect(isSameOrigin(aliasedHost)).toBe(true);
  });
});
