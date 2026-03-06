# ADVISOR SCOUT — SECURITY & BUG AUDIT
## Comprehensive review of all 4,050 lines across 21 files

---

## 🔴 CRITICAL ISSUES (must fix before deploy)

### 1. NO AUTHENTICATION — All API routes are publicly accessible
**Files**: All `/api/*` routes
**Risk**: Anyone who discovers your Vercel URL can run searches, trigger AI scoring (costing you money), export your data, and push to your CRM webhook.
**Fix**: Add API key middleware or Supabase Auth. At minimum, a simple shared secret header check on all routes.
**Status**: FIXED below

### 2. ERROR MESSAGES LEAK INTERNAL DETAILS
**Files**: All 9 API routes
**Risk**: `err.message` often contains stack traces, API key fragments, database connection strings, or internal paths. Sending this directly to the client exposes your infrastructure.
**Fix**: Return generic error messages to client, log full details server-side only.
**Status**: FIXED below

### 3. CRM WEBHOOK URL ACCEPTS ARBITRARY URLs (SSRF)
**File**: `src/app/api/export/route.ts` line 49
**Risk**: The POST endpoint takes a `webhookUrl` from the request body and makes a server-side fetch to it. An attacker could use this to probe your internal network, hit cloud metadata endpoints (169.254.169.254), or attack other services.
**Fix**: Validate webhook URL against an allowlist or require it to be stored in env vars, not passed per-request.
**Status**: FIXED below

### 4. NO INPUT VALIDATION ON SEARCH PARAMETERS
**File**: `src/app/api/search/route.ts` line 18
**Risk**: `states`, `centerCity`, etc. are passed directly into API queries and Supabase inserts without validation. Malformed input could cause injection in Lucene queries (SEC API uses Lucene syntax) or unexpected Supabase behavior.
**Fix**: Validate states against known list, sanitize city name, validate lat/lng as numbers.
**Status**: FIXED below

### 5. NO UUID VALIDATION ON ADVISOR IDs
**Files**: ai-score, ai-deep, scrape, advisor routes
**Risk**: `advisorId` from request body goes directly into `.eq("id", advisorId)`. While Supabase parameterizes queries (so SQL injection isn't the risk), invalid UUIDs will cause 500 errors with potentially revealing messages.
**Fix**: Validate UUID format before querying.
**Status**: FIXED below

---

## 🟡 MODERATE ISSUES

### 6. RATE LIMITER NOT APPLIED TO SEARCH ROUTE
**File**: `src/app/api/search/route.ts`
**Risk**: The search route calls SEC API, FINRA, and potentially Gemini — all costly — but doesn't check rate limits. Only ai-score and ai-deep have rate limiting.
**Status**: FIXED below

### 7. RATE LIMITER USES SEPARATE SUPABASE CALL PER CHECK
**File**: `src/lib/rate-limiter.ts`
**Risk**: Every rate limit check hits Supabase (with a 30s cache). Under batch operations (SONNET ALL on 200 advisors), this creates 200 Supabase calls just for rate checking.
**Improvement**: The in-memory cache helps, but should also batch-update usage counts.
**Status**: NOTED — cache mostly mitigates this

### 8. SUPABASE SERVICE ROLE KEY USED EVERYWHERE
**File**: `src/lib/supabase.ts`
**Risk**: The service role key bypasses Row Level Security entirely. Every API route uses it. If any route has a vulnerability, the attacker has full database access.
**Improvement**: Use anon key + RLS policies for read operations, service role only for writes that need it.
**Status**: NOTED — acceptable for v1 private tool, add RLS before multi-user

### 9. NO RETRY LOGIC ON EXTERNAL API CALLS
**Files**: sec-unified.ts, finra-api.ts, ai-engine.ts
**Risk**: If an API call fails transiently (network blip, rate limit), the whole operation fails. Especially problematic in masterSearch() which makes 20+ sequential calls.
**Improvement**: Add retry with exponential backoff for transient failures (429, 503, network errors).
**Status**: NOTED for v2

### 10. SCRAPE ROUTE DOESN'T CHECK RATE LIMITS
**File**: `src/app/api/scrape/route.ts`
**Risk**: Scraping uses Apify + Anthropic but doesn't call checkRateLimit.
**Status**: FIXED below

---

## 🟢 LOW / INFORMATIONAL

### 11. `catch {}` SWALLOWS ERRORS SILENTLY
**File**: search/route.ts (multiple places)
**Risk**: Empty catch blocks hide failures. If FINRA or IAPD calls fail, you get no indication.
**Improvement**: At minimum log the error.

### 12. ANTHROPIC CLIENT INSTANTIATED AT MODULE LEVEL
**File**: ai-engine.ts line 9
**Risk**: If ANTHROPIC_API_KEY is not set, the module crashes on import, taking down ALL routes (not just AI ones).
**Improvement**: Lazy-initialize the client.

### 13. SEC API KEY PASSED AS QUERY PARAMETER
**File**: sec-unified.ts — `?token=${getKey()}`
**Risk**: API keys in query parameters can be logged in server access logs, CDN logs, and browser history. The sec-api.io docs also support Authorization header.
**Improvement**: Use Authorization header instead.

### 14. NO PAGINATION ON SEARCH RESULTS
**File**: search/route.ts returns `filtered.slice(0, 100)`
**Risk**: Not a security issue, but searches with many results silently drop everything past 100.
**Improvement**: Add pagination parameters.

---

## SUGGESTIONS FOR IMPROVEMENT

### Architecture
1. **Add a job queue** for batch operations (SONNET ALL, SCRAPE ALL). Currently these are long-running HTTP requests that can timeout. Use Vercel's built-in cron + Supabase as job queue, or Inngest.
2. **Deduplicate across searches**. Currently each search creates new rows even if the same advisor was found before. Add a unique constraint on CRD number and upsert.
3. **Cache SEC API results**. If you search Georgia twice, you burn 2x credits for the same data. Cache firm/individual data in Supabase with a TTL.

### CRM Integration
4. **API key authentication for the webhook receiver**. When Chief of Staff receives pushes, it should validate an API key in the Authorization header.
5. **Idempotent imports**. The CRM import endpoint should handle duplicate contacts gracefully (upsert by CRD number, not blind insert).
6. **Two-way sync**. When you update a contact's pipeline stage in Chief of Staff, Advisor Scout should know (e.g., mark them as "in pipeline" so you don't re-prospect them).

### Data Quality
7. **Dedup BrokerCheck + SEC results by CRD**. Currently deduplication uses a Set of CRD numbers, but some advisors come from IAPD without individual CRDs (firm-level only).
8. **Track data freshness**. SEC filings update periodically. Store when data was fetched and re-fetch if stale (>30 days).

---
