// ═══════════════════════════════════════════════════
// AUTH MIDDLEWARE — Simple API key protection
// All API routes must call validateRequest() first
// ═══════════════════════════════════════════════════

import { NextResponse } from "next/server";

const API_KEY = process.env.SCOUT_API_KEY; // Set this in Vercel env vars

// For browser-to-API calls, the page sends this key in headers
// For CRM webhook calls, the external service sends it too
export function validateRequest(request: Request): { valid: boolean; error?: Response } {
  // If no API key is configured, allow all requests (dev mode)
  if (!API_KEY) return { valid: true };

  const authHeader = request.headers.get("Authorization");
  const queryKey = new URL(request.url).searchParams.get("key");
  const providedKey = authHeader?.replace("Bearer ", "") || queryKey;

  if (providedKey !== API_KEY) {
    return {
      valid: false,
      error: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  return { valid: true };
}

// Safe error response — never leak internal details
export function safeError(err: unknown, context: string): Response {
  const message = err instanceof Error ? err.message : "Unknown error";
  // Log full error server-side
  console.error(`[${context}]`, err);
  // Return sanitized message to client
  return NextResponse.json(
    { error: `${context} failed. Check server logs for details.` },
    { status: 500 }
  );
}

// Validate UUID format
export function isValidUUID(str: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

// Validate state code
const VALID_STATES = new Set([
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS",
  "KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY",
  "NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
]);

export function validateStates(states: unknown): string[] | null {
  if (!Array.isArray(states) || states.length === 0 || states.length > 50) return null;
  const valid = states.filter((s): s is string => typeof s === "string" && VALID_STATES.has(s.toUpperCase()));
  return valid.length > 0 ? valid.map(s => s.toUpperCase()) : null;
}

export function sanitizeCity(city: unknown): string | null {
  if (typeof city !== "string") return null;
  // Remove anything that isn't alphanumeric, space, period, hyphen, or apostrophe
  const cleaned = city.replace(/[^a-zA-Z0-9\s.\-']/g, "").trim().slice(0, 100);
  return cleaned || null;
}

export function validateCoordinate(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const num = Number(val);
  if (isNaN(num) || num < -180 || num > 180) return null;
  return num;
}

// Validate webhook URL — must be HTTPS and not internal
const BLOCKED_HOSTS = ["localhost", "127.0.0.1", "0.0.0.0", "169.254.169.254", "metadata.google", "metadata.aws"];

export function validateWebhookUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (BLOCKED_HOSTS.some(h => parsed.hostname.includes(h))) return null;
    if (parsed.hostname.match(/^10\.|^172\.(1[6-9]|2[0-9]|3[01])\.|^192\.168\./)) return null;
    return url;
  } catch {
    return null;
  }
}
