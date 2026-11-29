import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getAuthConfig, readSessionToken, SESSION_COOKIE } from "./session";

export const PRIVATE_NO_STORE = "private, no-store";

export const readRequestSession = cache(async () => {
  const config = getAuthConfig();
  if (!config) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return readSessionToken(token, config.secret);
});

export async function requirePageSession(): Promise<void> {
  const session = await readRequestSession();
  if (!session) redirect("/login");
}

export async function requireApiSession(): Promise<NextResponse | null> {
  const session = await readRequestSession();
  if (session) return null;
  return NextResponse.json(
    { error: "Unauthorized" },
    { status: 401, headers: { "Cache-Control": PRIVATE_NO_STORE } }
  );
}
