import { NextResponse } from "next/server";
import {
  allowLoginAttempt,
  clientKey,
  createSessionToken,
  credentialsMatch,
  getAuthConfig,
  isSameOrigin,
  requestIsHttps,
  safeNextPath,
  sessionCookieOptions,
  SESSION_COOKIE,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function loginRedirect(request: Request, next: string) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", "1");
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });
  }

  const config = getAuthConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Sign-in is unavailable" },
      { status: 503, headers: NO_STORE }
    );
  }

  if (!allowLoginAttempt(clientKey(request))) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429, headers: NO_STORE }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  let username = "";
  let password = "";
  let next = "/";
  let formPost = false;

  if (contentType.includes("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400, headers: NO_STORE }
      );
    }
    const record =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    username = typeof record.username === "string" ? record.username.trim() : "";
    password = typeof record.password === "string" ? record.password : "";
    next = safeNextPath(typeof record.next === "string" ? record.next : null);
  } else {
    formPost = true;
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid form body" },
        { status: 400, headers: NO_STORE }
      );
    }
    username = String(form.get("username") ?? "").trim();
    const passwordField = form.get("password");
    password = typeof passwordField === "string" ? passwordField : "";
    const nextField = form.get("next");
    next = safeNextPath(typeof nextField === "string" ? nextField : null);
  }

  if (!credentialsMatch(username, password, config.username, config.password)) {
    if (formPost) return loginRedirect(request, next);
    return NextResponse.json(
      { error: "Invalid username or password" },
      { status: 401, headers: NO_STORE }
    );
  }

  const token = createSessionToken(config.secret);
  const response = formPost
    ? NextResponse.redirect(new URL(next, request.url), 303)
    : NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(
    SESSION_COOKIE,
    token,
    sessionCookieOptions(requestIsHttps(request))
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
