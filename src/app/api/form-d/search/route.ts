import { NextRequest, NextResponse } from "next/server";
import { SearchParamsSchema, type SearchResult } from "@/lib/sec-api/types";
import { fanOutSearch } from "@/lib/sec-api/fan-out";
import { interpretQuery } from "@/lib/ai/interpret-query";
import { cacheKey, getFromCache, setInCache, CACHE_TTL } from "@/lib/cache/redis";
import { checkRateLimit, checkDailyBudget, recordCreditsUsed } from "@/lib/cache/rate-limit";

export const maxDuration = 60; // seconds (Node.js runtime for long pagination)
export const runtime = "nodejs";

// Rate limits: generous for normal use, protective against abuse
const SEARCH_RATE_LIMIT = 10; // max searches per window
const SEARCH_WINDOW = 60; // 60-second window

export async function POST(req: NextRequest) {
  try {
    // Rate limit by IP (10 searches/minute — plenty for normal use)
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const rl = await checkRateLimit(`search:${ip}`, SEARCH_RATE_LIMIT, SEARCH_WINDOW);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many searches. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.resetIn) },
        }
      );
    }

    const body = await req.json();

    // If raw natural language query, interpret it first
    let params = body;
    if (body.naturalQuery && typeof body.naturalQuery === "string") {
      params = await interpretQuery(body.naturalQuery);
    }

    // Validate
    const validated = SearchParamsSchema.parse(params);

    // Check cache (cached results don't cost anything)
    const key = cacheKey("search", validated);
    const cached = await getFromCache<SearchResult>(key);
    if (cached) {
      return NextResponse.json({ ...cached, meta: { ...cached.meta, cached: true } });
    }

    // Check daily credit budget before making API calls
    const budget = await checkDailyBudget(0); // peek, don't increment yet
    if (!budget.allowed) {
      return NextResponse.json(
        {
          error: "Daily search budget reached. Cached results are still available. Try again tomorrow.",
          used: budget.used,
          budget: budget.budget,
        },
        { status: 429 }
      );
    }

    // Run fan-out search
    const result = await fanOutSearch(validated);

    // Record actual API calls used
    const pagesUsed = result.meta?.creditsUsed ?? 1;
    await recordCreditsUsed(pagesUsed);

    // Cache the result
    await setInCache(key, result, CACHE_TTL.SEARCH);

    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[search route]", msg.slice(0, 300));

    if (err instanceof Error && err.name === "ZodError") {
      return NextResponse.json(
        { error: "Invalid search parameters", details: (err as any).errors },
        { status: 400 }
      );
    }

    const status = msg.includes("rate limit")
      ? 429
      : msg.includes("invalid or expired")
        ? 401
        : 500;

    return NextResponse.json(
      { error: msg || "Search failed" },
      { status }
    );
  }
}
