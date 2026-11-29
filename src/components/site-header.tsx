import { NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { readRequestSession } from "@/lib/auth/guard";

export async function SiteHeader() {
  const session = await readRequestSession();

  return (
    <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <a href={session ? "/" : "/login"} className="flex items-center gap-2 font-bold text-sm">
          <svg
            className="h-5 w-5 text-primary"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          Advisor Scout
        </a>
        <div className="flex items-center gap-4 text-sm">
          {session ? <NavLinks /> : null}
          {session ? (
            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Sign out
              </button>
            </form>
          ) : null}
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
}
