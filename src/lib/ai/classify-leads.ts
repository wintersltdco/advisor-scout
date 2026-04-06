import "server-only";
import type { AdvisorLead, LeadType } from "../sec-api/types";
import { cacheKey, getFromCache, setInCache, CACHE_TTL } from "../cache/redis";

const MAX_BATCH = 40; // names per Haiku call
const MAX_CALLS = 2; // max Haiku calls per search (80 names)
const CLASSIFY_TIMEOUT = 15_000;
const CACHE_TTL_CLASSIFY = CACHE_TTL.AI_INTERPRET; // 30 days

const SYSTEM_PROMPT = `You classify SEC Form D sales compensation recipient names as "individual" (a human person to prospect) or "firm" (a company/entity to filter out).

Rules:
- Corporate suffixes (LLC, Inc, Corp, LP, Ltd, etc.) → "firm"
- Names matching the associated broker-dealer name → "firm" (the BD itself, not a rep)
- ALL CAPS names with no corporate suffix are usually real people (SEC filers capitalize) → "individual"
- Names with suffixes like Jr., Sr., II, III, IV → "individual"
- Single-word entries → "firm" (trade names)
- "First Last" or "First M. Last" patterns → "individual"
- Names containing &, "and", or multiple commas → "firm"
- Descriptions or sentences (>3 words with verbs/prepositions) → "firm"

Return ONLY a JSON array: [{"i":0,"t":"individual"},{"i":1,"t":"firm"}]
where "i" is the index and "t" is the type. No other text.`;

interface ClassifyEntry {
  name: string;
  bdName: string;
  hasCRD: boolean;
}

/**
 * Determine if a lead is ambiguous enough to warrant AI classification.
 * Returns true for names that the regex classifier might get wrong.
 */
export function isAmbiguous(lead: AdvisorLead): boolean {
  const name = lead.leadName.trim();

  // Names with CRDs + corporate patterns — regex says "individual" but might be wrong
  // e.g., "DAI Securities, LLC" with CRD 36673
  if (lead.leadCRD && /\b(LLC|Inc|Corp|Ltd|LP|LLP)\b/i.test(name)) return true;

  // ALL CAPS names without CRD — regex may default to "firm" but they could be people
  if (!lead.leadCRD && name === name.toUpperCase() && name.length > 3) return true;

  // Names classified as "firm" that have no obvious corporate suffix
  // These might be real people with unusual names
  if (
    lead.leadType === "firm" &&
    !/\b(LLC|Inc|Corp|Ltd|LP|LLP|Company|Co\.|Group|Partners|Holdings)\b/i.test(name) &&
    name.split(/\s+/).length >= 2 &&
    name.split(/\s+/).length <= 4
  ) {
    return true;
  }

  // Names classified as "individual" that match their BD name — likely a firm
  if (
    lead.leadType === "individual" &&
    lead.firmName &&
    lead.leadName.toLowerCase() === lead.firmName.toLowerCase()
  ) {
    return true;
  }

  return false;
}

/**
 * Batch-classify ambiguous leads using Claude Haiku.
 * Falls back silently to regex classification on error.
 */
export async function classifyLeadsWithAI(
  leads: AdvisorLead[]
): Promise<AdvisorLead[]> {
  const apiKey = process.env.AI_GATEWAY_API_KEY;
  if (!apiKey) return leads;

  // Find ambiguous leads
  const ambiguous: { index: number; lead: AdvisorLead }[] = [];
  for (let i = 0; i < leads.length; i++) {
    if (isAmbiguous(leads[i])) {
      ambiguous.push({ index: i, lead: leads[i] });
    }
  }

  if (ambiguous.length === 0) return leads;

  // Check cache first for each name
  const uncached: typeof ambiguous = [];
  for (const entry of ambiguous) {
    const key = classifyCacheKey(entry.lead.leadName, entry.lead.firmName);
    const cached = await getFromCache<LeadType>(key);
    if (cached) {
      leads[entry.index] = { ...leads[entry.index], leadType: cached };
    } else {
      uncached.push(entry);
    }
  }

  if (uncached.length === 0) return leads;

  // Batch into groups of MAX_BATCH, limited to MAX_CALLS
  const batches: typeof ambiguous[] = [];
  for (let i = 0; i < Math.min(uncached.length, MAX_BATCH * MAX_CALLS); i += MAX_BATCH) {
    batches.push(uncached.slice(i, i + MAX_BATCH));
  }

  // Run batches in parallel
  const results = await Promise.allSettled(
    batches.map((batch) => classifyBatch(batch, apiKey))
  );

  for (const result of results) {
    if (result.status === "fulfilled") {
      for (const { index, leadType } of result.value) {
        leads[index] = { ...leads[index], leadType };
      }
    }
    // Failures silently keep the regex classification
  }

  return leads;
}

/** Classify a single batch of names via Haiku */
async function classifyBatch(
  batch: { index: number; lead: AdvisorLead }[],
  apiKey: string
): Promise<{ index: number; leadType: LeadType }[]> {
  const entries: ClassifyEntry[] = batch.map((b) => ({
    name: b.lead.leadName,
    bdName: b.lead.firmName,
    hasCRD: Boolean(b.lead.leadCRD?.trim()),
  }));

  const userPrompt = entries
    .map((e, i) => `${i}. "${e.name}" | BD: "${e.bdName}" | CRD: ${e.hasCRD ? "yes" : "no"}`)
    .join("\n");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLASSIFY_TIMEOUT);

  try {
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
          max_tokens: 300,
          temperature: 0,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.error("[classify-leads] Gateway error:", response.status);
      return [];
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content ?? "";

    // Parse JSON array from response
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const parsed: Array<{ i: number; t: string }> = JSON.parse(jsonMatch[0]);
    const results: { index: number; leadType: LeadType }[] = [];

    for (const item of parsed) {
      if (
        typeof item.i === "number" &&
        item.i >= 0 &&
        item.i < batch.length &&
        (item.t === "individual" || item.t === "firm")
      ) {
        const originalIndex = batch[item.i].index;
        const leadType = item.t as LeadType;
        results.push({ index: originalIndex, leadType });

        // Cache the result
        const lead = batch[item.i].lead;
        const key = classifyCacheKey(lead.leadName, lead.firmName);
        setInCache(key, leadType, CACHE_TTL_CLASSIFY).catch(() => {});
      }
    }

    return results;
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === "AbortError") {
      console.warn("[classify-leads] Haiku timed out");
    } else {
      console.error("[classify-leads] Error:", err instanceof Error ? err.message?.slice(0, 200) : String(err));
    }
    return [];
  }
}

function classifyCacheKey(name: string, firmName: string): string {
  return cacheKey("classify", `${name.toLowerCase()}|${firmName.toLowerCase()}`);
}
