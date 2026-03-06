// ═══════════════════════════════════════════════════
// PRE-FILTER — Should this advisor be shown at all?
// Rule-based, no AI cost. Runs after data retrieval,
// before AI scoring.
// ═══════════════════════════════════════════════════

import type { Advisor } from "../types";

const STRONG_SIGNALS = [
  "1031", "dst", "alternative investment", "syndication", "private placement",
  "non-traded", "caia", "ccim", "opportunity zone", "private equity",
  "private credit", "interval fund", "real estate fund",
];

const AUTO_EXCLUDE = [
  "403(b) plan", "457 plan", "group retirement",
  "passive index only", "annuity only", "insurance only",
  "plan sponsor", "plan consultant",
];

export function shouldIncludeAdvisor(advisor: Partial<Advisor>): boolean {
  const text = [
    advisor.bio,
    advisor.firm_focus,
    (advisor.certifications || []).join(" "),
  ].filter(Boolean).join(" ").toLowerCase();

  // Always include: confirmed Form D sales comp
  if ((advisor as any).scraped_data?.formD) return true;
  if ((advisor as any).scraped_data?.formDIssuer) return true;

  // Always include: strong individual keyword signals
  if (STRONG_SIGNALS.some(s => text.includes(s))) return true;

  // Always include: small firm with alt ADV
  if (advisor.firm_adv_alts && (advisor.reps_at_firm || 99) <= 5) return true;

  // Always include: high avg client + firm has alt ADV
  if (advisor.firm_adv_alts && (advisor.avg_client_size || 0) >= 1500000) return true;

  // Always include: Hybrid registration (can sell commissioned alts)
  if (advisor.reg_type === "Hybrid" && advisor.firm_adv_alts) return true;

  // Auto-exclude: clearly non-alt profiles
  if (AUTO_EXCLUDE.some(s => text.includes(s)) && !STRONG_SIGNALS.some(s => text.includes(s))) {
    return false;
  }

  // Include if firm ADV shows alts (might be an alt person at the firm)
  if (advisor.firm_adv_alts) return true;

  // Exclude: no alt signals at all
  return false;
}
