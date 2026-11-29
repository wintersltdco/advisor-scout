import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getAuthConfig,
  readSessionToken,
  safeNextPath,
  SESSION_COOKIE,
} from "@/lib/auth/session";

const PUBLIC_PATHS = new Set(["/login", "/api/auth/login", "/api/auth/logout"]);

function unauthorized() {
  return NextResponse.json(
    { error: "Unauthorized" },
    { status: 401, headers: { "Cache-Control": "private, no-store" } }
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const config = getAuthConfig();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = config ? readSessionToken(token, config.secret) : null;

  if (PUBLIC_PATHS.has(pathname)) {
    if (pathname === "/login" && session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) return unauthorized();
    const login = new URL("/login", request.url);
    const next = safeNextPath(pathname);
    if (next !== "/") login.searchParams.set("next", next);
    const response = NextResponse.redirect(login);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
