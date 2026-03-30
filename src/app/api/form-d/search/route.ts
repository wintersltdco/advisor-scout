import { NextRequest, NextResponse } from "next/server";
import { SearchParamsSchema } from "@/lib/sec-api/types";
import { fanOutSearch } from "@/lib/sec-api/fan-out";
import { interpretQuery } from "@/lib/ai/interpret-query";
import { cacheKey, getFromCache, setInCache, CACHE_TTL } from "@/lib/cache/redis";

export const maxDuration = 60; // seconds (Node.js runtime for long pagination)
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // If raw natural language query, interpret it first
    let params = body;
    if (body.naturalQuery && typeof body.naturalQuery === "string") {
      params = await interpretQuery(body.naturalQuery);
    }

    // Validate
    const validated = SearchParamsSchema.parse(params);

    // Check cache
    const key = cacheKey("search", validated);
    const cached = await getFromCache<any>(key);
    if (cached) {
      return NextResponse.json({ ...cached, meta: { ...cached.meta, cached: true } });
    }

    // Run fan-out search
    const result = await fanOutSearch(validated);

    // Cache the result
    await setInCache(key, result, CACHE_TTL.SEARCH);

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("[search route]", err.message?.slice(0, 300));

    if (err.name === "ZodError") {
      return NextResponse.json(
        { error: "Invalid search parameters", details: err.errors },
        { status: 400 }
      );
    }

    const status = err.message?.includes("rate limit")
      ? 429
      : err.message?.includes("invalid or expired")
        ? 401
        : 500;

    return NextResponse.json(
      { error: err.message || "Search failed" },
      { status }
    );
  }
}
