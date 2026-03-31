import { escapeLucene, escapeQuotes, luceneAnd, luceneDateRange } from "../utils/lucene";
import { DST_KEYWORDS } from "./constants";
import type { SearchParams } from "./types";

/**
 * Build a geographic filter that searches across fund address, rep address,
 * and states of solicitation. Use this everywhere we filter by state — the
 * rep selling in Georgia may be on a filing where the fund is in New York.
 */
function geoStateClause(state: string): string {
  const st = escapeQuotes(state);
  return (
    `(primaryIssuer.issuerAddress.stateOrCountry:"${st}"` +
    ` OR offeringData.salesCompensationList.recipient.recipientAddress.stateOrCountry:"${st}"` +
    ` OR offeringData.salesCompensationList.recipient.statesOfSolicitationList.state:"${st}")`
  );
}

function geoCityClause(city: string): string {
  const ct = escapeQuotes(city);
  return (
    `(primaryIssuer.issuerAddress.city:"${ct}"` +
    ` OR offeringData.salesCompensationList.recipient.recipientAddress.city:"${ct}")`
  );
}

/**
 * Build a Lucene query string for the sec-api.io Form D API.
 * Returns the query string and a label describing the strategy used.
 */
export function buildFormDQuery(
  params: SearchParams
): { query: string; strategyLabel: string } {
  const strategy = params.strategy ?? "advisors";

  switch (strategy) {
    case "dst":
      return buildDSTQuery(params);
    case "regD":
      return buildRegDQuery(params);
    case "firm":
      return buildFirmQuery(params);
    case "custom":
      return buildCustomQuery(params);
    case "advisors":
    default:
      return buildAdvisorsQuery(params);
  }
}

// ── Strategy A: DST/1031 Search ──
// Targets offerings related to DSTs using entity name, industry group,
// entity type, TIC checkbox, and Reg D exemptions.
function buildDSTQuery(params: SearchParams): {
  query: string;
  strategyLabel: string;
} {
  const parts: string[] = [];

  // Core DST identification: entity name keywords OR structure signals OR TIC
  const nameKeywords = (params.keywords?.length ? params.keywords : ["DST", "1031", "Delaware Statutory", "statutory trust"])
    .map((k) => `"${escapeQuotes(k)}"`)
    .join(" OR ");

  parts.push(
    `(primaryIssuer.entityName:(${nameKeywords})` +
      ` OR (offeringData.industryGroup.industryGroupType:"Real Estate" AND primaryIssuer.entityType:"Business Trust")` +
      ` OR offeringData.typesOfSecuritiesOffered.isTenantInCommonType:true)`
  );

  // Reg D exemptions (506b or 506c)
  parts.push(
    `offeringData.federalExemptionsExclusions.item:("06b" OR "06c")`
  );

  // Geographic filter — search fund, rep address, and states of solicitation
  if (params.state) {
    parts.push(geoStateClause(params.state));
  }

  // Date range
  const dateClause = luceneDateRange("filedAt", params.dateFrom, params.dateTo);
  if (dateClause) parts.push(dateClause);

  return { query: luceneAnd(parts), strategyLabel: "DST/1031" };
}

// ── Strategy B: Broad Advisor Search (Geography) ──
// No industry or keyword filters — captures ALL Form D filings in a state.
// All sales comp recipients become advisor leads.
function buildAdvisorsQuery(params: SearchParams): {
  query: string;
  strategyLabel: string;
} {
  const parts: string[] = [];

  if (params.state) {
    parts.push(geoStateClause(params.state));
  }

  if (params.city) {
    parts.push(geoCityClause(params.city));
  }

  const dateClause = luceneDateRange("filedAt", params.dateFrom, params.dateTo);
  if (dateClause) parts.push(dateClause);

  // If no filters at all, default to last 6 months
  if (parts.length === 0) {
    const sixMonthsAgo = new Date(Date.now() - 180 * 86400000)
      .toISOString()
      .slice(0, 10);
    parts.push(luceneDateRange("filedAt", sixMonthsAgo));
  }

  return { query: luceneAnd(parts), strategyLabel: "Advisors by geography" };
}

// ── Strategy C: Custom Keyword Search ──
// Multi-field OR: searches across recipient name, BD name, and entity name.
// Ported from sec-enrich.js pattern.
function buildCustomQuery(params: SearchParams): {
  query: string;
  strategyLabel: string;
} {
  const parts: string[] = [];

  if (params.keywords?.length) {
    const keyword = params.keywords
      .map((k) => `"${escapeQuotes(k)}"`)
      .join(" OR ");

    // OR across three fields for broad matching
    parts.push(
      `(offeringData.salesCompensationList.recipient.recipientName:(${keyword})` +
        ` OR offeringData.salesCompensationList.recipient.associatedBDName:(${keyword})` +
        ` OR primaryIssuer.entityName:(${keyword}))`
    );
  }

  if (params.state) {
    parts.push(geoStateClause(params.state));
  }

  const dateClause = luceneDateRange("filedAt", params.dateFrom, params.dateTo);
  if (dateClause) parts.push(dateClause);

  return { query: luceneAnd(parts), strategyLabel: "Custom keyword" };
}

// ── Strategy E: Reg D Private Placement Search ──
// Searches by exemption type (506b/506c) and industry group.
// Finds private real estate credit, development, private equity, etc.
function buildRegDQuery(params: SearchParams): {
  query: string;
  strategyLabel: string;
} {
  const parts: string[] = [];

  // Exemption type filter
  const exemption = params.exemption;
  if (exemption) {
    parts.push(
      `offeringData.federalExemptionsExclusions.item:"${exemption}"`
    );
  } else {
    // Default to both 506(b) and 506(c)
    parts.push(
      `offeringData.federalExemptionsExclusions.item:("06b" OR "06c")`
    );
  }

  // Industry group filter
  if (params.industryGroup) {
    parts.push(
      `offeringData.industryGroup.industryGroupType:"${escapeQuotes(params.industryGroup)}"`
    );
  }

  // Keywords in entity name (e.g., "credit", "development")
  if (params.keywords?.length) {
    const nameKeywords = params.keywords
      .map((k) => `"${escapeQuotes(k)}"`)
      .join(" OR ");
    parts.push(`primaryIssuer.entityName:(${nameKeywords})`);
  }

  // Geographic filter — search fund, rep address, and states of solicitation
  if (params.state) {
    parts.push(geoStateClause(params.state));
  }

  // Date range
  const dateClause = luceneDateRange("filedAt", params.dateFrom, params.dateTo);
  if (dateClause) parts.push(dateClause);

  // Default to last 6 months if no date or geo filter
  if (!params.state && !params.dateFrom) {
    const sixMonthsAgo = new Date(Date.now() - 180 * 86400000)
      .toISOString()
      .slice(0, 10);
    parts.push(luceneDateRange("filedAt", sixMonthsAgo));
  }

  // Build label
  const labelParts: string[] = [];
  if (exemption === "06b") labelParts.push("506(b)");
  else if (exemption === "06c") labelParts.push("506(c)");
  else labelParts.push("Reg D");
  if (params.industryGroup) labelParts.push(params.industryGroup);
  if (params.keywords?.length) labelParts.push(params.keywords.join(", "));

  return { query: luceneAnd(parts), strategyLabel: labelParts.join(" — ") };
}

// ── Strategy D: Firm/BD Search ──
// Finds all reps at a specific broker-dealer or advisory firm.
function buildFirmQuery(params: SearchParams): {
  query: string;
  strategyLabel: string;
} {
  const parts: string[] = [];

  if (params.firmName) {
    const safeName = escapeQuotes(params.firmName);
    parts.push(
      `(offeringData.salesCompensationList.recipient.associatedBDName:"${safeName}"` +
        ` OR offeringData.salesCompensationList.recipient.recipientName:"${safeName}"` +
        ` OR primaryIssuer.entityName:"${safeName}")`
    );
  }

  if (params.state) {
    parts.push(geoStateClause(params.state));
  }

  const dateClause = luceneDateRange("filedAt", params.dateFrom, params.dateTo);
  if (dateClause) parts.push(dateClause);

  return { query: luceneAnd(parts), strategyLabel: `Firm: ${params.firmName ?? "unknown"}` };
}

/**
 * Build queries for all applicable fan-out strategies.
 * Returns an array of { query, strategyLabel } to run in parallel.
 */
export function buildFanOutQueries(params: SearchParams): Array<{
  query: string;
  strategyLabel: string;
}> {
  const queries: Array<{ query: string; strategyLabel: string }> = [];

  // Always include the primary strategy
  queries.push(buildFormDQuery(params));

  // If DST strategy, also run a broad geographic query to catch non-DST advisors in the area
  if (params.strategy === "dst" && params.state) {
    queries.push(buildAdvisorsQuery({ ...params, strategy: "advisors" }));
  }

  // If custom keyword, also run entity name search
  if (params.strategy === "custom" && params.keywords?.length) {
    const dstKeywords = params.keywords.filter((k) =>
      DST_KEYWORDS.some((dk) => dk.toLowerCase().includes(k.toLowerCase()))
    );
    if (dstKeywords.length > 0) {
      queries.push(buildDSTQuery({ ...params, keywords: dstKeywords }));
    }
  }

  // If broad advisor search with no keywords, also try a DST-focused query
  if (params.strategy === "advisors" && params.state) {
    queries.push(
      buildDSTQuery({ ...params, strategy: "dst", keywords: ["DST", "1031"] })
    );
  }

  // If Reg D strategy, also run a broad geographic query to pick up more reps
  if (params.strategy === "regD" && params.state) {
    queries.push(buildAdvisorsQuery({ ...params, strategy: "advisors" }));
  }

  // If DST or advisors strategy, also run Reg D real estate to catch private credit/development
  if ((params.strategy === "dst" || params.strategy === "advisors") && params.state) {
    queries.push(
      buildRegDQuery({
        ...params,
        strategy: "regD",
        industryGroup: "Real Estate",
        keywords: undefined,
      })
    );
  }

  return queries;
}
