import Link from "next/link";
import { SEARCH_PRESETS } from "@/lib/sec-api/presets";

export default function Home() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-12">
      {/* Hero */}
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold tracking-tight">Advisor Scout</h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          Search SEC Form D filings to discover financial advisors involved in
          private placements, DST/1031 offerings, and alternative investments.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/search"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            Start Searching
          </Link>
        </div>
      </div>

      {/* How it works */}
      <div className="grid sm:grid-cols-3 gap-6">
        {[
          {
            title: "Smart Search",
            desc: 'Type natural language queries like "DST advisors in Colorado" \u2014 AI interprets your intent.',
            icon: (
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
              </svg>
            ),
          },
          {
            title: "Multi-Strategy Search",
            desc: "Every search runs 2-3 query strategies in parallel, merging results for maximum coverage.",
            icon: (
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M16 18l2-2v-3M8 18l-2-2v-3M12 2v10M4.93 10.93l2.83 2.83M16.24 13.76l2.83-2.83" />
              </svg>
            ),
          },
          {
            title: "Filter & Export",
            desc: "Filter by firm, DST confidence, state, exemption type \u2014 then export leads to CSV.",
            icon: (
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
              </svg>
            ),
          },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-lg border bg-card p-5 space-y-2"
          >
            <div className="text-primary">{item.icon}</div>
            <h3 className="font-semibold text-sm">{item.title}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      {/* Quick presets */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Quick Searches</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SEARCH_PRESETS.map((preset) => (
            <Link
              key={preset.id}
              href="/search"
              className="flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
            >
              <div>
                <div className="text-xs font-medium">{preset.label}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {preset.description}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
