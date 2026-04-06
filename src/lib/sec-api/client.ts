import "server-only";
import type { FormDOffering } from "./types";

const FORM_D_ENDPOINT = "https://api.sec-api.io/form-d";
const PAGE_SIZE = 50;
const REQUEST_TIMEOUT = 30_000;

function getApiKey(): string {
  const key = process.env.SEC_API_KEY;
  if (!key) throw new Error("SEC_API_KEY not configured");
  return key;
}

export interface FormDQueryOptions {
  query: string;
  from?: number;
  size?: number;
  sort?: Array<Record<string, { order: "asc" | "desc" }>>;
}

export interface FormDApiResponse {
  total?: { value: number; relation?: string };
  offerings?: FormDOffering[];
}

/** Execute a single page query against sec-api.io Form D API */
export async function queryFormD(
  options: FormDQueryOptions
): Promise<FormDApiResponse> {
  const key = getApiKey();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  try {
    const res = await fetch(FORM_D_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: key,
      },
      body: JSON.stringify({
        query: options.query,
        from: options.from ?? 0,
        size: options.size ?? PAGE_SIZE,
        sort: options.sort ?? [{ filedAt: { order: "desc" } }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          "SEC API key invalid or expired. Check SEC_API_KEY env var."
        );
      }
      if (res.status === 429) {
        throw new Error(
          "sec-api.io rate limit reached. If you upgraded to paid: ensure SEC_API_KEY in Vercel matches your new key."
        );
      }
      throw new Error(
        `sec-api.io returned ${res.status}: ${body.slice(0, 300)}`
      );
    }

    return (await res.json()) as FormDApiResponse;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `sec-api.io request timed out after ${REQUEST_TIMEOUT / 1000}s. Try a narrower search.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Paginate through all Form D results for a query */
export async function paginateFormD(
  query: string,
  maxResults: number = 500
): Promise<{ offerings: FormDOffering[]; total: number; pagesQueried: number }> {
  const allOfferings: FormDOffering[] = [];
  let totalReported = 0;
  const maxPages = Math.min(40, Math.ceil(maxResults / PAGE_SIZE));

  for (let page = 0; page < maxPages; page++) {
    const from = page * PAGE_SIZE;
    const data = await queryFormD({ query, from, size: PAGE_SIZE });

    const offerings = data.offerings ?? [];
    totalReported = data.total?.value ?? totalReported ?? offerings.length;
    allOfferings.push(...offerings);

    // Stop if we got fewer results than page size (end of results)
    if (offerings.length < PAGE_SIZE) break;
    if (allOfferings.length >= maxResults) break;
    if (totalReported > 0 && allOfferings.length >= totalReported) break;
  }

  return {
    offerings: allOfferings.slice(0, maxResults),
    total: totalReported,
    pagesQueried: Math.min(
      maxPages,
      Math.ceil(allOfferings.length / PAGE_SIZE)
    ),
  };
}
