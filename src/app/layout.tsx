import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Advisor Scout — SEC Form D Search",
  description:
    "Search SEC Form D filings to discover advisors selling private placements, DSTs, and alternative investments.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
        <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 font-bold text-sm">
              <svg
                className="h-5 w-5 text-primary"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              Advisor Scout
            </a>
            <div className="flex items-center gap-4 text-sm">
              <a
                href="/search"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Search
              </a>
              <a
                href="/leads"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Saved Leads
              </a>
              <ThemeToggle />
            </div>
          </div>
        </nav>
        <main className="flex-1">
          <QueryProvider>{children}</QueryProvider>
        </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
