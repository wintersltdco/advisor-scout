// ── DST / 1031 Keywords ──
export const DST_KEYWORDS = [
  "1031",
  "DST",
  "Delaware Statutory Trust",
  "statutory trust",
  "tenant in common",
  "TIC",
  "like-kind exchange",
  "net lease",
  "NNN",
  "triple net",
  "Reg D",
  "506(b)",
  "506(c)",
  "private placement",
  "real estate syndication",
  "opportunity zone",
  "qualified opportunity",
  "private equity real estate",
  "REIT",
  "non-traded REIT",
  "interval fund",
  "private credit",
  "accredited investor",
];

// ── Known DST Sponsors ──
export const DST_SPONSORS = [
  "Inland",
  "Passco",
  "Carter Validus",
  "Hines",
  "Black Creek",
  "Cantor Fitzgerald",
  "ExchangeRight",
  "Capital Square",
  "Steadfast",
  "NexPoint",
  "Moody National",
  "Bluerock",
  "Cole Credit",
  "American Realty Capital",
  "KBS",
  "Lightstone",
  "Resource Capital",
];

// ── Synonym / Concept Expansion ──
export const SYNONYMS: Record<string, string[]> = {
  dst: ["Delaware Statutory Trust", "statutory trust", "1031 exchange", "like-kind exchange", "1031"],
  alternatives: ["private placement", "Reg D", "506(b)", "non-traded REIT", "interval fund", "private credit"],
  "real estate": ["REIT", "net lease", "NNN", "triple net", "real estate syndication", "commercial real estate"],
  "1031": ["1031 exchange", "like-kind exchange", "tax deferred exchange", "DST", "Delaware Statutory Trust"],
};

// ── Region Maps ──
export const REGIONS: Record<string, string[]> = {
  southwest: ["AZ", "NM", "NV", "UT", "CO"],
  southeast: ["AL", "FL", "GA", "KY", "MS", "NC", "SC", "TN", "VA", "WV"],
  northeast: ["CT", "DE", "ME", "MD", "MA", "NH", "NJ", "NY", "PA", "RI", "VT"],
  midwest: ["IL", "IN", "IA", "KS", "MI", "MN", "MO", "NE", "ND", "OH", "SD", "WI"],
  "west coast": ["CA", "OR", "WA"],
  "texas area": ["TX", "OK", "LA", "AR"],
  "mountain west": ["CO", "ID", "MT", "WY", "UT"],
  "pacific northwest": ["OR", "WA", "ID"],
  "new england": ["CT", "ME", "MA", "NH", "RI", "VT"],
  "mid-atlantic": ["DE", "MD", "NJ", "NY", "PA"],
  "deep south": ["AL", "GA", "LA", "MS", "SC"],
  "sun belt": ["AZ", "CA", "FL", "GA", "NV", "NM", "TX"],
};

// ── US States ──
export const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

// Reverse lookup: state name → abbreviation
export const STATE_LOOKUP: Record<string, string> = {};
for (const [abbr, name] of Object.entries(US_STATES)) {
  STATE_LOOKUP[name.toLowerCase()] = abbr;
  STATE_LOOKUP[abbr.toLowerCase()] = abbr;
}

// ── Industry Groups (from sec-api.io Form D docs) ──
export const INDUSTRY_GROUPS = [
  "Agriculture",
  "Banking & Financial Services",
  "Commercial Banking",
  "Insurance",
  "Investing",
  "Investment Banking",
  "Pooled Investment Fund",
  "Other Banking & Financial Services",
  "Health Care",
  "Manufacturing",
  "Real Estate",
  "Commercial",
  "Construction",
  "REITS & Finance",
  "Residential",
  "Other Real Estate",
  "Retailing",
  "Restaurants",
  "Technology",
  "Travel",
  "Other",
  "Business Services",
  "Energy",
];

// ── Federal Exemptions ──
export const EXEMPTION_LABELS: Record<string, string> = {
  "04": "Rule 504(b)(1)",
  "04.1": "Rule 504(b)(1)(i)",
  "04.2": "Rule 504(b)(1)(ii)",
  "04.3": "Rule 504(b)(1)(iii)",
  "06b": "Rule 506(b)",
  "06c": "Rule 506(c)",
  "4a5": "Section 4(a)(5)",
  "3C": "Investment Company Act Section 3(c)",
  "3C.1": "Section 3(c)(1)",
  "3C.2": "Section 3(c)(2)",
  "3C.3": "Section 3(c)(3)",
  "3C.4": "Section 3(c)(4)",
  "3C.5": "Section 3(c)(5)",
  "3C.6": "Section 3(c)(6)",
  "3C.7": "Section 3(c)(7)",
  "3C.9": "Section 3(c)(9)",
  "3C.10": "Section 3(c)(10)",
  "3C.11": "Section 3(c)(11)",
  "3C.12": "Section 3(c)(12)",
  "3C.13": "Section 3(c)(13)",
  "3C.14": "Section 3(c)(14)",
};

// ── Firm Type Heuristics ──
const RIA_INDICATORS = [
  "advisor", "advisory", "wealth management", "financial planning",
  "investment counsel", "capital management", "asset management",
  "fiduciary", "registered investment",
];

const BD_INDICATORS = [
  "securities", "broker", "dealer", "wirehouse",
  "financial services", "capital markets",
];

export function inferFirmType(firmName: string): "BD" | "RIA" | "unknown" {
  const lower = (firmName || "").toLowerCase();
  if (!lower) return "unknown";
  const riaScore = RIA_INDICATORS.filter((k) => lower.includes(k)).length;
  const bdScore = BD_INDICATORS.filter((k) => lower.includes(k)).length;
  if (riaScore > bdScore) return "RIA";
  if (bdScore > riaScore) return "BD";
  // If associated BD field is populated, it's a BD
  return "unknown";
}
