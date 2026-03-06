// ═══════════════════════════════════════════════════
// ADVISOR SCOUT — Core Type Definitions
// ═══════════════════════════════════════════════════

// ── Database types (matches Supabase schema) ──

export type RegType = "RIA" | "BD" | "Hybrid" | "Unknown";
export type ScrapeStatus = "pending" | "running" | "done" | "error";
export type SignalStrength = "strong" | "moderate" | "weak" | "negative";
export type AIConfidence = "high" | "medium" | "low";
export type AIVerdict = "STRONG PROSPECT" | "LIKELY PROSPECT" | "POSSIBLE" | "UNLIKELY" | "NOT A FIT";
export type FundProspectType = "allocator" | "competitor" | "both" | null;

export interface Signal {
  label: string;
  strength: SignalStrength;
}

export interface Advisor {
  id?: string;
  search_id: string;
  name: string;
  crd_number?: string | null;
  firm_name?: string | null;
  firm_crd?: string | null;
  reg_type?: RegType;
  reps_at_firm?: number | null;
  firm_adv_alts?: boolean;
  firm_focus?: string | null;
  state?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distance_miles?: number | null;
  bio?: string | null;
  certifications?: string[];
  aum_millions?: number | null;
  avg_client_size?: number | null;
  years_experience?: number | null;
  website_url?: string | null;
  website_content?: string | null;
  blog_posts?: string[];
  news_mentions?: string[];
  linkedin_url?: string | null;
  kw_pre_score?: number;
  ai_score?: number | null;
  ai_confidence?: AIConfidence | null;
  ai_verdict?: AIVerdict | null;
  ai_reasoning?: string | null;
  ai_signals?: Signal[] | null;
  ai_outreach?: string | null;
  ai_anti_signals?: string | null;
  ai_client_note?: string | null;
  adv_alt_allocation_pct?: number | null;
  adv_allocations?: InvestmentAllocations | null;
  adv_other_description?: string | null;
  has_alt_disclosures?: boolean;
  disclosure_summary?: string | null;
  is_barred?: boolean;
  private_fund_count?: number;
  private_fund_type?: FundProspectType;
  private_fund_summary?: string | null;
  form_d_confirmed?: boolean;
  form_d_summary?: string | null;
  form_d_offerings?: FormDOffering[] | null;
  opus_analysis?: string | null;
  opus_analyzed_at?: string | null;
  scrape_status?: ScrapeStatus;
  scraped_data?: Record<string, unknown> | null;
  scraped_at?: string | null;
  hidden?: boolean;
  starred?: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Search {
  id?: string;
  states: string[];
  center_city?: string | null;
  center_lat?: number | null;
  center_lng?: number | null;
  radius_miles?: number | null;
  total_results?: number;
  created_at?: string;
}

// ── SEC API types ──

export interface ADVFirm {
  firmName: string;
  firmCRD: string;
  state: string;
  city: string;
  repsAtFirm: number;
  aum: number;
  totalAccounts: number;
  avgClientSize: number;
  website: string | null;
  secNumber: string;
  brochureNames: string[];
  altBrochures: string[];
  hasAltBrochures: boolean;
  privateFunds: PrivateFund[];
  hasPrivateFunds: boolean;
  compensation: string;
  isFormDIssuer?: boolean;
  formDIssuerData?: RIAIssuerData | null;
  geminiAnalysis?: GeminiBrochureResult | null;
  geminiAltProducts?: string[];
  geminiClientTypes?: string[];
  geminiCompensation?: string;
  rawFiling?: Record<string, unknown>;
}

export interface ADVIndividual {
  name: string;
  crd: string;
  firmCRD: string;
  exams: string[];
  designations: string[];
  currentEmployers: unknown[];
  firmData?: ADVFirm;
}

export interface PrivateFund {
  name: string;
  grossAssets: number;
  isManaged?: boolean;
  type?: string;
}

// ── Form D types ──

export interface FormDOffering {
  issuer: string;
  filed: string;
  amount: number;
  type: string;
}

export interface SalesCompEntry {
  recipientName: string;
  bdName: string;
  bdCRD: string;
  individualCRD: string;
  states: Set<string> | string[];
  offerings: FormDOffering[];
  totalComp: number;
}

export interface SalesCompResult {
  confirmed: boolean;
  matchType: "individual" | "firm";
  recipientName: string;
  bdName: string;
  offeringCount: number;
  sponsors: string[];
  states: string[];
  recentOfferings: FormDOffering[];
  summary: string;
}

export interface RIAIssuerData {
  isIssuer: boolean;
  offeringCount: number;
  offerings: Array<{
    name: string;
    amount: number;
    filed: string;
    type: unknown;
    investors: number;
  }>;
  summary: string;
}

// ── FINRA types ──

export interface BrokerCheckIndividual {
  name: string;
  crd: string;
  regType: RegType;
  firmName: string;
  firmCRD: string;
  branchCity: string;
  branchState: string;
  numDisclosures: number;
  numLicenses: number;
  yearsExperience: number;
  designations: string[];
}

export interface BrokerCheckFirm {
  name: string;
  crd: string;
  city: string;
  state: string;
  numBranches: number;
  numReps: number;
}

// ── ADV Analysis types ──

export interface InvestmentAllocations {
  exchangeListedEquity: number;
  nonExchangeEquity: number;
  govSecurities: number;
  corpBonds: number;
  cdsMuniBonds: number;
  municipalBonds: number;
  registeredInvestmentCo: number;
  pooledInvestmentsRegistered: number;
  pooledInvestmentsNonRegistered: number;
  optionsFutures: number;
  realEstate: number;
  insurance: number;
  cashAndEquivalents: number;
  other: number;
  otherDescription: string;
}

export interface AllocationAnalysis {
  allocations: InvestmentAllocations;
  altAllocation: number;
  hasNonRegisteredPooled: boolean;
  hasRealEstate: boolean;
  hasAltOther: boolean;
  otherDescription: string;
  signals: Signal[];
}

export interface DisclosureAnalysis {
  hasAltDisclosures: boolean;
  altDisclosures: Array<{
    type: string;
    date: string;
    altKeywords: string[];
    summary: string;
  }>;
  isBarred: boolean;
  barDetails: string | null;
  signals: Signal[];
  totalDisclosures: number;
}

export interface FundAnalysis {
  hasFunds: boolean;
  fundCount: number;
  funds: Array<{
    name: string;
    grossAssets: number;
    isManaged: boolean;
    type: string;
  }>;
  totalGrossAssets: number;
  prospectType: FundProspectType;
  signals: Signal[];
}

export interface ADVCompositeScore {
  score: number;
  exclude: boolean;
  reason?: string;
  signals: Signal[];
  allocations: AllocationAnalysis;
  disclosures: DisclosureAnalysis;
  funds: FundAnalysis;
  summary: string;
}

// ── AI Engine types ──

export interface SonnetScoreResult {
  success: boolean;
  score?: number;
  confidence?: AIConfidence;
  verdict?: AIVerdict;
  reasoning?: string;
  signals?: Signal[];
  clientNote?: string;
  antiSignals?: string;
  outreach?: string;
  error?: string;
}

// ── Gemini types ──

export interface GeminiBrochureResult {
  offersAlts: boolean;
  altProducts: string[];
  clientTypes: string[];
  compensation: string;
  confidence: string;
  summary: string;
}

// ── Web Scraper types ──

export interface WebIntelResult {
  pagesScraped: number;
  totalTextLength: number;
  altScore: number;
  definitiveMatches: Array<{ term: string; url?: string; context?: string }>;
  strongMatches: Array<{ term: string; url?: string; context?: string }>;
  contextualMatches: Array<{ term: string; url?: string }>;
  negativeMatches: Array<{ term: string; url?: string; context?: string }>;
  sponsorMentions: Array<{ sponsor: string; url?: string }>;
  blogPosts: Array<{ title: string; url?: string }>;
  teamBios: string[];
  certificationsMentioned: string[];
  productPages: Array<{ url: string; title: string }>;
  signals: Signal[];
  summary: string;
  rawContent?: string;
  websiteUrl?: string;
  bioSummary?: string;
}

// ── API Request/Response types ──

export interface SearchRequest {
  states: string[];
  centerCity?: string;
  centerLat?: number | null;
  centerLng?: number | null;
  radiusMiles?: number | null;
}

export interface SearchResponse {
  searchId: string;
  total: number;
  totalRaw: number;
  confirmedAltSellers: number;
  riaIssuers: number;
  dataSource: string;
  advisors: Advisor[];
  error?: string;
}

// ── Master Search Result ──

export interface MasterSearchResult {
  firms: ADVFirm[];
  salesCompMap: Map<string, SalesCompEntry>;
  riaIssuers: Array<{ firmCRD: string } & RIAIssuerData>;
  individuals: ADVIndividual[];
  enforcement: unknown[];
  creditsEstimate: number;
}
