import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readRequestSession } from "@/lib/auth/guard";
import { getAuthConfig, safeNextPath } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in — Advisor Scout",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const [session, params] = await Promise.all([
    readRequestSession(),
    searchParams,
  ]);
  if (session) redirect("/");

  const next = safeNextPath(params.next);
  const showError = params.error === "1";
  const configured = getAuthConfig() !== null;

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
      <div className="rounded-xl border bg-card p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="text-sm text-muted-foreground">
            Advisor Scout is available to signed-in users.
          </p>
        </div>

        {configured ? (
          <form action="/api/auth/login" method="post" className="space-y-4">
            <input type="hidden" name="next" value={next} />
            <div className="space-y-1.5">
              <label htmlFor="username" className="text-sm font-medium">
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
            {showError ? (
              <p className="text-sm text-destructive" role="alert">
                Invalid username or password.
              </p>
            ) : null}
            <button
              type="submit"
              className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Sign in
            </button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            Sign-in is temporarily unavailable.
          </p>
        )}
      </div>
    </div>
  );
}
