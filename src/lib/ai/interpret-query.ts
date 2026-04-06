import "server-only";
import { z } from "zod";
import { cacheKey, getFromCache, setInCache, CACHE_TTL } from "../cache/redis";
import { US_STATES, STATE_LOOKUP, REGIONS } from "../sec-api/constants";
import type { SearchParams } from "../sec-api/types";

const InterpretedQuerySchema = z.object({
  strategy: z.enum(["dst", "advisors", "custom", "firm", "regD"]),
  keywords: z.array(z.string()).optional(),
  states: z.array(z.string()).optional(),
  city: z.string().optional(),
  firmName: z.string().optional(),
  industryGroup: z.string().optional(),
  exemption: z.enum(["06b", "06c"]).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  repsFocus: z.boolean().optional(),
  radiusMiles: z.number().optional(),
  centerCity: z.string().optional(),
});

type InterpretedQuery = z.infer<typeof InterpretedQuerySchema>;

const SYSTEM_PROMPT = `You are a search query interpreter for a SEC Form D advisor search tool. The user is a financial advisor looking for other advisors who sell private placements, DSTs (Delaware Statutory Trusts), 1031 exchanges, and alternative investments.

Your job: convert vague natural language queries into structured search parameters.

STRATEGIES:
- "dst" — user wants DST/1031/alternative investment advisors
- "regD" — user wants advisors selling 506(b)/506(c) private placements (private real estate credit, development, private equity, private credit, etc.)
- "advisors" — user wants any advisors in a specific geography
- "firm" — user wants advisors at a specific firm/broker-dealer
- "custom" — user wants to search by specific keywords

INDUSTRY GROUPS (for regD strategy): "Real Estate", "Banking and Financial Services", "Pooled Investment Fund", "Other", "Commercial", "Construction", "Energy", "Technology"

REGIONS (expand these to state codes):
${Object.entries(REGIONS).map(([name, states]) => `- "${name}" → ${JSON.stringify(states)}`).join("\n")}

STATE CODES: ${Object.keys(US_STATES).join(", ")}

DATE INTERPRETATION (today is ${new Date().toISOString().slice(0, 10)}):
- "recently" / "lately" → last 6 months
- "this year" → from Jan 1 of current year
- "last year" → from Jan 1 to Dec 31 of previous year
- "past N months" → from N months ago to today

Return a JSON object with these fields:
- strategy: one of "dst", "advisors", "custom", "firm"
- keywords: array of search keywords (only for dst/custom strategies)
- states: array of 2-letter state codes (expand regions to individual states)
- city: city name if specified
- firmName: firm/BD name if searching for a specific firm
- industryGroup: one of the industry groups listed above (for regD strategy)
- exemption: "06b" for 506(b) or "06c" for 506(c) — only if user specifies one
- dateFrom: YYYY-MM-DD format if date range specified
- dateTo: YYYY-MM-DD format if date range specified
- repsFocus: true if user specifically mentions reps/representatives/brokers
- radiusMiles: number if user specifies a radius (e.g., "within 100 miles")
- centerCity: city name for radius center

Only include fields that are clearly implied by the query. Omit optional fields rather than guessing.`;

/**
 * Use Claude Haiku to interpret a vague natural language query
 * into structured search params. Cached in Redis for 30 days.
 */
export async function interpretQuery(
  rawQuery: string
): Promise<SearchParams> {
  // Quick regex fallback for simple patterns (skip AI cost)
  const simple = trySimpleParse(rawQuery);
  if (simple) return simple;

  // Check cache
  const key = cacheKey("ai-interpret", rawQuery.toLowerCase().trim());
  const cached = await getFromCache<SearchParams>(key);
  if (cached) return cached;

  // Call Claude Haiku via Vercel AI Gateway
  const apiKey = process.env.AI_GATEWAY_API_KEY;
  if (!apiKey) {
    // Fallback to simple parsing if no AI key
    return fallbackParse(rawQuery);
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30_000);

    const response = await fetch(
      "https://ai-gateway.vercel.sh/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "anthropic/claude-haiku-4.5",
          max_tokens: 500,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: rawQuery },
          ],
        }),
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.error("[ai-interpret] Gateway error:", response.status);
      return fallbackParse(rawQuery);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content ?? "";

    // Extract JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallbackParse(rawQuery);

    const parsed = InterpretedQuerySchema.parse(JSON.parse(jsonMatch[0]));
    const params = interpretedToSearchParams(parsed);

    // Cache the interpretation
    await setInCache(key, params, CACHE_TTL.AI_INTERPRET);

    return params;
  } catch (e: unknown) {
    console.error("[ai-interpret] Error:", e instanceof Error ? e.message?.slice(0, 200) : String(e));
    return fallbackParse(rawQuery);
  }
}

/** Convert AI interpretation to SearchParams */
function interpretedToSearchParams(q: InterpretedQuery): SearchParams {
  const params: SearchParams = {
    strategy: q.strategy,
  };

  if (q.keywords?.length) params.keywords = q.keywords;
  if (q.states?.length) {
    params.state = q.states[0]; // primary state for single-state queries
    if (q.states.length > 1) params.states = q.states; // all states for region searches
  }
  if (q.city) params.city = q.city;
  if (q.firmName) params.firmName = q.firmName;
  if (q.industryGroup) params.industryGroup = q.industryGroup;
  if (q.exemption) params.exemption = q.exemption;
  if (q.dateFrom) params.dateFrom = q.dateFrom;
  if (q.dateTo) params.dateTo = q.dateTo;
  if (q.repsFocus) params.repsFocus = q.repsFocus;
  if (q.radiusMiles) params.radiusMiles = q.radiusMiles;
  if (q.centerCity) params.centerCity = q.centerCity;

  return params;
}

/** Try simple regex patterns before calling AI */
function trySimpleParse(raw: string): SearchParams | null {
  const lower = raw.toLowerCase().trim();

  // Direct state code: "TX" or "California"
  if (lower.length === 2 && STATE_LOOKUP[lower]) {
    return { strategy: "advisors", state: STATE_LOOKUP[lower] };
  }

  // "advisors in [state]"
  const stateMatch = lower.match(
    /(?:advisors?|reps?|brokers?)\s+(?:in|from)\s+(\w[\w\s]*)/
  );
  if (stateMatch) {
    const candidate = stateMatch[1].trim();
    const stateCode = STATE_LOOKUP[candidate];
    if (stateCode) {
      const isDST = /dst|1031|statutory trust/i.test(lower);
      return {
        strategy: isDST ? "dst" : "advisors",
        state: stateCode,
        keywords: isDST ? ["DST", "1031"] : undefined,
      };
    }
  }

  return null;
}

/** Fallback parsing when AI is unavailable */
function fallbackParse(raw: string): SearchParams {
  const lower = raw.toLowerCase().trim();
  const params: SearchParams = { strategy: "advisors" };

  // Detect strategy
  if (/dst|1031|delaware statutory|statutory trust/i.test(lower)) {
    params.strategy = "dst";
    params.keywords = ["DST", "1031", "Delaware Statutory Trust"];
  } else if (/506\s*\(?b\)?|506b|private\s+placement|private\s+credit|private\s+equity|private\s+real\s+estate|reg\s*d|development\s+fund|credit\s+fund|bridge\s+(loan|fund)|mezzanine/i.test(lower)) {
    params.strategy = "regD";
    // Detect specific exemption
    if (/506\s*\(?b\)?|506b/i.test(lower)) params.exemption = "06b";
    else if (/506\s*\(?c\)?|506c/i.test(lower)) params.exemption = "06c";
    // Detect industry
    if (/real\s*estate|development|credit\s*fund|bridge|construction/i.test(lower)) {
      params.industryGroup = "Real Estate";
    }
    // Extract keywords for entity name search
    const regDKeywords: string[] = [];
    if (/credit/i.test(lower)) regDKeywords.push("credit");
    if (/development/i.test(lower)) regDKeywords.push("development");
    if (/bridge/i.test(lower)) regDKeywords.push("bridge");
    if (/mezzanine/i.test(lower)) regDKeywords.push("mezzanine");
    if (/equity/i.test(lower)) regDKeywords.push("equity");
    if (regDKeywords.length) params.keywords = regDKeywords;
  } else if (/firm|bd|broker.?dealer|company/i.test(lower)) {
    params.strategy = "firm";
  }

  // Extract state
  for (const [name, code] of Object.entries(STATE_LOOKUP)) {
    if (lower.includes(name) && name.length > 2) {
      params.state = code;
      break;
    }
  }
  // Also check 2-letter codes
  if (!params.state) {
    const words = lower.split(/\s+/);
    for (const w of words) {
      if (w.length === 2 && STATE_LOOKUP[w]) {
        params.state = STATE_LOOKUP[w];
        break;
      }
    }
  }

  // Check regions
  if (!params.state) {
    for (const [region, states] of Object.entries(REGIONS)) {
      if (lower.includes(region)) {
        params.state = states[0]; // Use first state as primary
        break;
      }
    }
  }

  // Default date range: last 6 months
  const sixMonthsAgo = new Date(Date.now() - 180 * 86400000)
    .toISOString()
    .slice(0, 10);
  params.dateFrom = sixMonthsAgo;

  return params;
}
