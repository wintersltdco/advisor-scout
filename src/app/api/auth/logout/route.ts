import { NextResponse } from "next/server";
import {
  isSameOrigin,
  requestIsHttps,
  sessionCookieOptions,
  SESSION_COOKIE,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const response = NextResponse.redirect(new URL("/login", request.url), 303);
  response.cookies.set(SESSION_COOKIE, "", {
    ...sessionCookieOptions(requestIsHttps(request)),
    maxAge: 0,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
