// ═══════════════════════════════════════════════════
// KEYWORD SCORER — Fast rule-based pre-scoring
// No AI calls, no cost. Used for initial sort before AI scoring.
// ═══════════════════════════════════════════════════

import type { Advisor } from "../types";

const ALT_KEYWORDS = [
  "1031", "dst", "alternative", "syndication", "private placement",
  "opportunity zone", "non-traded", "reit", "private equity",
  "private credit", "accredited", "interval fund", "bdc",
  "direct participation", "real estate fund", "like-kind",
];

const ANTI_KEYWORDS = [
  "do not recommend alternative", "don't use alternative",
  "avoid alternative", "no alternative", "index funds only",
  "passive index", "evidence-based only",
];

export function keywordPreScore(advisor: Partial<Advisor>): number {
  let score = 0;

  const text = [
    advisor.bio,
    advisor.firm_focus,
    (advisor.certifications || []).join(" "),
    advisor.website_content,
    (advisor.blog_posts || []).join(" "),
  ].filter(Boolean).join(" ").toLowerCase();

  // Alt keyword matches (+5 each, max 60)
  let kwHits = 0;
  for (const kw of ALT_KEYWORDS) {
    if (text.includes(kw)) {
      score += 5;
      kwHits++;
    }
  }

  // Anti-keyword penalty
  for (const kw of ANTI_KEYWORDS) {
    if (text.includes(kw)) score -= 20;
  }

  // Solo/small firm with alt ADV (+15)
  if ((advisor.reps_at_firm || 99) <= 2 && advisor.firm_adv_alts) score += 15;
  else if ((advisor.reps_at_firm || 99) <= 5 && advisor.firm_adv_alts) score += 8;

  // High avg client size (+10)
  if ((advisor.avg_client_size || 0) >= 2000000) score += 10;
  else if ((advisor.avg_client_size || 0) >= 1000000) score += 5;

  // CAIA/CCIM certs (+8 each)
  const certs = (advisor.certifications || []).map(c => c.toLowerCase());
  if (certs.some(c => c.includes("caia"))) score += 8;
  if (certs.some(c => c.includes("ccim"))) score += 8;

  // Hybrid registration bonus (+5)
  if (advisor.reg_type === "Hybrid") score += 5;

  return Math.max(0, Math.min(score, 100));
}
