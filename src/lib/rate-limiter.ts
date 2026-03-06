// ═══════════════════════════════════════════════════
// RATE LIMITER — Hard caps to prevent surprise bills
// Tracks usage per service per day/month
// Stores counts in Supabase for persistence across deploys
// ═══════════════════════════════════════════════════

import { getSupabaseServer } from "./supabase";

export interface RateLimitConfig {
  service: string;
  dailyLimit: number;
  monthlyLimit: number;
  costPerCall: number; // Estimated USD cost per API call
  dailyBudget: number; // Max USD per day
  monthlyBudget: number; // Max USD per month
}

export interface UsageRecord {
  service: string;
  daily_count: number;
  monthly_count: number;
  daily_cost: number;
  monthly_cost: number;
  last_reset_day: string;
  last_reset_month: string;
}

// ── DEFAULT LIMITS ──
// Conservative defaults — you can raise these in env vars
export const LIMITS: Record<string, RateLimitConfig> = {
  "sec-api-adv": {
    service: "sec-api-adv",
    dailyLimit: parseInt(process.env.SEC_ADV_DAILY_LIMIT || "20"),
    monthlyLimit: parseInt(process.env.SEC_ADV_MONTHLY_LIMIT || "90"), // Free tier: 100 total
    costPerCall: 0,
    dailyBudget: 0,
    monthlyBudget: 0,
  },
  "sec-api-formd": {
    service: "sec-api-formd",
    dailyLimit: parseInt(process.env.SEC_FORMD_DAILY_LIMIT || "25"),
    monthlyLimit: parseInt(process.env.SEC_FORMD_MONTHLY_LIMIT || "90"),
    costPerCall: 0,
    dailyBudget: 0,
    monthlyBudget: 0,
  },
  "sec-api-fulltext": {
    service: "sec-api-fulltext",
    dailyLimit: parseInt(process.env.SEC_FULLTEXT_DAILY_LIMIT || "15"),
    monthlyLimit: parseInt(process.env.SEC_FULLTEXT_MONTHLY_LIMIT || "90"),
    costPerCall: 0,
    dailyBudget: 0,
    monthlyBudget: 0,
  },
  "anthropic-sonnet": {
    service: "anthropic-sonnet",
    dailyLimit: parseInt(process.env.SONNET_DAILY_LIMIT || "200"),
    monthlyLimit: parseInt(process.env.SONNET_MONTHLY_LIMIT || "3000"),
    costPerCall: 0.003, // ~$0.003 per scoring call
    dailyBudget: parseFloat(process.env.SONNET_DAILY_BUDGET || "10.00"),
    monthlyBudget: parseFloat(process.env.SONNET_MONTHLY_BUDGET || "15.00"),
  },
  "anthropic-opus": {
    service: "anthropic-opus",
    dailyLimit: parseInt(process.env.OPUS_DAILY_LIMIT || "30"),
    monthlyLimit: parseInt(process.env.OPUS_MONTHLY_LIMIT || "500"),
    costPerCall: 0.02, // ~$0.02 per deep analysis
    dailyBudget: parseFloat(process.env.OPUS_DAILY_BUDGET || "10.00"),
    monthlyBudget: parseFloat(process.env.OPUS_MONTHLY_BUDGET || "15.00"),
  },
  "anthropic-scrape": {
    service: "anthropic-scrape",
    dailyLimit: parseInt(process.env.SCRAPE_DAILY_LIMIT || "100"),
    monthlyLimit: parseInt(process.env.SCRAPE_MONTHLY_LIMIT || "1500"),
    costPerCall: 0.005,
    dailyBudget: parseFloat(process.env.SCRAPE_DAILY_BUDGET || "10.00"),
    monthlyBudget: parseFloat(process.env.SCRAPE_MONTHLY_BUDGET || "10.00"),
  },
  gemini: {
    service: "gemini",
    dailyLimit: parseInt(process.env.GEMINI_DAILY_LIMIT || "40"),
    monthlyLimit: parseInt(process.env.GEMINI_MONTHLY_LIMIT || "800"),
    costPerCall: 0.001,
    dailyBudget: parseFloat(process.env.GEMINI_DAILY_BUDGET || "10.00"),
    monthlyBudget: parseFloat(process.env.GEMINI_MONTHLY_BUDGET || "10.00"),
  },
  apify: {
    service: "apify",
    dailyLimit: parseInt(process.env.APIFY_DAILY_LIMIT || "30"),
    monthlyLimit: parseInt(process.env.APIFY_MONTHLY_LIMIT || "500"),
    costPerCall: 0.01,
    dailyBudget: parseFloat(process.env.APIFY_DAILY_BUDGET || "10.00"),
    monthlyBudget: parseFloat(process.env.APIFY_MONTHLY_BUDGET || "10.00"),
  },
};

// In-memory cache to avoid hitting Supabase on every check
const usageCache: Map<string, { record: UsageRecord; fetchedAt: number }> = new Map();
const CACHE_TTL = 30_000; // 30 seconds

function today(): string {
  return new Date().toISOString().split("T")[0];
}

function thisMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

// ── CHECK: Can we make this API call? ──
export async function checkRateLimit(service: string): Promise<{
  allowed: boolean;
  reason?: string;
  usage?: UsageRecord;
}> {
  const config = LIMITS[service];
  if (!config) return { allowed: true }; // Unknown service, allow

  const usage = await getUsage(service);

  // Check daily count
  if (usage.daily_count >= config.dailyLimit) {
    return {
      allowed: false,
      reason: `Daily limit reached for ${service}: ${usage.daily_count}/${config.dailyLimit}`,
      usage,
    };
  }

  // Check monthly count
  if (usage.monthly_count >= config.monthlyLimit) {
    return {
      allowed: false,
      reason: `Monthly limit reached for ${service}: ${usage.monthly_count}/${config.monthlyLimit}`,
      usage,
    };
  }

  // Check daily budget
  if (config.dailyBudget > 0 && usage.daily_cost >= config.dailyBudget) {
    return {
      allowed: false,
      reason: `Daily budget exhausted for ${service}: $${usage.daily_cost.toFixed(2)}/$${config.dailyBudget.toFixed(2)}`,
      usage,
    };
  }

  // Check monthly budget
  if (config.monthlyBudget > 0 && usage.monthly_cost >= config.monthlyBudget) {
    return {
      allowed: false,
      reason: `Monthly budget exhausted for ${service}: $${usage.monthly_cost.toFixed(2)}/$${config.monthlyBudget.toFixed(2)}`,
      usage,
    };
  }

  return { allowed: true, usage };
}

// ── RECORD: Log that we made an API call ──
export async function recordUsage(service: string, calls: number = 1): Promise<void> {
  const config = LIMITS[service];
  const cost = (config?.costPerCall || 0) * calls;

  const supabase = getSupabaseServer();
  const d = today();
  const m = thisMonth();

  // Upsert usage record
  const { data: existing } = await supabase
    .from("api_usage")
    .select("*")
    .eq("service", service)
    .single();

  if (existing) {
    const updates: Record<string, any> = {};

    // Reset daily if new day
    if (existing.last_reset_day !== d) {
      updates.daily_count = calls;
      updates.daily_cost = cost;
      updates.last_reset_day = d;
    } else {
      updates.daily_count = (existing.daily_count || 0) + calls;
      updates.daily_cost = (existing.daily_cost || 0) + cost;
    }

    // Reset monthly if new month
    if (existing.last_reset_month !== m) {
      updates.monthly_count = calls;
      updates.monthly_cost = cost;
      updates.last_reset_month = m;
    } else {
      updates.monthly_count = (existing.monthly_count || 0) + calls;
      updates.monthly_cost = (existing.monthly_cost || 0) + cost;
    }

    await supabase.from("api_usage").update(updates).eq("service", service);
  } else {
    await supabase.from("api_usage").insert({
      service,
      daily_count: calls,
      monthly_count: calls,
      daily_cost: cost,
      monthly_cost: cost,
      last_reset_day: d,
      last_reset_month: m,
    });
  }

  // Invalidate cache
  usageCache.delete(service);
}

// ── GET USAGE: Current counts for a service ──
async function getUsage(service: string): Promise<UsageRecord> {
  // Check cache
  const cached = usageCache.get(service);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
    return cached.record;
  }

  const supabase = getSupabaseServer();
  const { data } = await supabase
    .from("api_usage")
    .select("*")
    .eq("service", service)
    .single();

  const d = today();
  const m = thisMonth();

  const record: UsageRecord = {
    service,
    daily_count: data?.last_reset_day === d ? (data.daily_count || 0) : 0,
    monthly_count: data?.last_reset_month === m ? (data.monthly_count || 0) : 0,
    daily_cost: data?.last_reset_day === d ? (data.daily_cost || 0) : 0,
    monthly_cost: data?.last_reset_month === m ? (data.monthly_cost || 0) : 0,
    last_reset_day: d,
    last_reset_month: m,
  };

  usageCache.set(service, { record, fetchedAt: Date.now() });
  return record;
}

// ── GET ALL USAGE: Dashboard data ──
export async function getAllUsage(): Promise<{
  services: Record<string, { usage: UsageRecord; config: RateLimitConfig }>;
  totalDailyCost: number;
  totalMonthlyCost: number;
}> {
  const services: Record<string, { usage: UsageRecord; config: RateLimitConfig }> = {};
  let totalDailyCost = 0;
  let totalMonthlyCost = 0;

  for (const [key, config] of Object.entries(LIMITS)) {
    const usage = await getUsage(key);
    services[key] = { usage, config };
    totalDailyCost += usage.daily_cost;
    totalMonthlyCost += usage.monthly_cost;
  }

  return { services, totalDailyCost, totalMonthlyCost };
}

// ── WRAPPER: Rate-limited API call ──
export async function rateLimitedCall<T>(
  service: string,
  fn: () => Promise<T>,
  calls: number = 1
): Promise<{ data: T | null; limited: boolean; reason?: string }> {
  const check = await checkRateLimit(service);

  if (!check.allowed) {
    console.warn(`RATE LIMITED [${service}]: ${check.reason}`);
    return { data: null, limited: true, reason: check.reason };
  }

  try {
    const data = await fn();
    await recordUsage(service, calls);
    return { data, limited: false };
  } catch (err: any) {
    // Still record the usage even on error (the API call was made)
    await recordUsage(service, calls);
    throw err;
  }
}
