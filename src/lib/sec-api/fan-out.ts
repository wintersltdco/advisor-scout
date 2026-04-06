import "server-only";
import { paginateFormD } from "./client";
import { buildFanOutQueries } from "./queries";
import { extractAdvisors, mergeStrategyResults } from "./transform";
import { classifyLeadsWithAI } from "../ai/classify-leads";
import type { AdvisorLead, SearchParams, SearchResult } from "./types";

/**
 * Core fan-out runner: takes pre-built queries, executes in parallel,
 * merges and deduplicates results.
 */
const MAX_TOTAL_PAGES = 60; // Hard cap: ~60 API calls per search max

async function runFanOut(
  queries: Array<{ query: string; strategyLabel: string }>,
  limit: number,
  options?: { repsFocus?: boolean }
): Promise<SearchResult> {
  // Distribute the page budget evenly across queries
  const perQueryPages = Math.max(2, Math.floor(MAX_TOTAL_PAGES / queries.length));
  const perQueryLimit = perQueryPages * 50; // 50 results per page

  const settled = await Promise.allSettled(
    queries.map(async ({ query, strategyLabel }) => {
      const { offerings, total, pagesQueried } = await paginateFormD(
        query,
        perQueryLimit
      );
      const advisors = extractAdvisors(offerings, strategyLabel, options);
      return { advisors, total, pagesQueried, query, strategyLabel };
    })
  );

  const strategyResults: AdvisorLead[][] = [];
  const strategies: string[] = [];
  let totalFilings = 0;
  let filingsScanned = 0;
  let totalPagesQueried = 0;
  const queriesUsed: string[] = [];

  for (const result of settled) {
    if (result.status === "fulfilled") {
      strategyResults.push(result.value.advisors);
      strategies.push(result.value.strategyLabel);
      totalFilings = Math.max(totalFilings, result.value.total);
      filingsScanned += result.value.pagesQueried * 50;
      totalPagesQueried += result.value.pagesQueried;
      queriesUsed.push(result.value.query);
    } else {
      console.error("[fan-out] Strategy failed:", result.reason?.message);
    }
  }

  // If all strategies failed, throw so the user sees an error
  if (strategyResults.length === 0 && settled.length > 0) {
    const firstError = settled.find((r) => r.status === "rejected");
    throw new Error(
      firstError?.status === "rejected"
        ? firstError.reason?.message || "All search strategies failed"
        : "All search strategies failed"
    );
  }

  let advisors = mergeStrategyResults(strategyResults);

  // AI-powered fuzzy classification for ambiguous leads
  try {
    advisors = await classifyLeadsWithAI(advisors);
  } catch (e: unknown) {
    console.warn("[fan-out] AI classify skipped:", e instanceof Error ? e?.message?.slice(0, 100) : String(e));
  }

  return {
    advisors: advisors.slice(0, limit),
    meta: {
      totalFilings,
      filingsScanned,
      queryUsed: queriesUsed.join(" ||| "),
      strategies,
      cached: false,
      creditsUsed: totalPagesQueried,
    },
  };
}

/**
 * Run multi-strategy fan-out search.
 * Builds 2-3 different Lucene queries, runs them in parallel against sec-api.io,
 * extracts advisors from each result set, then merges and deduplicates.
 * Leads found by multiple strategies rank higher.
 */
export async function fanOutSearch(
  params: SearchParams
): Promise<SearchResult> {
  const limit = params.limit ?? 500;
  const opts = { repsFocus: params.repsFocus ?? true }; // Default: focus on sales-comp reps

  // If multiple states provided (region search), limit to 3 states to control API costs.
  // Each state gets its own fan-out queries (typically 2), so 3 states = ~6 queries max.
  if (params.states && params.states.length > 1) {
    const allQueries: Array<{ query: string; strategyLabel: string }> = [];
    for (const st of params.states.slice(0, 3)) {
      const stateParams = { ...params, state: st, states: undefined };
      allQueries.push(...buildFanOutQueries(stateParams));
    }
    return runFanOut(allQueries, limit, opts);
  }

  return runFanOut(buildFanOutQueries(params), limit, opts);
}
