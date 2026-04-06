import "server-only";
import type { Redis } from "@upstash/redis";

let redis: Redis | null = null;
let initialized = false;

async function getRedis() {
  if (initialized) return redis;
  initialized = true;

  const url =
    process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

  if (!url || !token) {
    redis = null;
    return null;
  }

  try {
    const { Redis } = await import("@upstash/redis");
    redis = new Redis({ url, token });
    return redis;
  } catch {
    redis = null;
    return null;
  }
}

/**
 * Sliding-window rate limiter using Redis.
 * Returns { allowed, remaining, resetIn } where resetIn is seconds.
 * If Redis is unavailable, allows the request (fail-open).
 */
export async function checkRateLimit(
  identifier: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
  const store = await getRedis();
  if (!store) return { allowed: true, remaining: maxRequests, resetIn: 0 };

  const key = `scout:rl:${identifier}`;
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - windowSeconds;

  try {
    // Use a sorted set: score = timestamp, member = unique id
    const pipeline = store.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart); // remove expired
    pipeline.zcard(key); // count current window
    pipeline.zadd(key, { score: now, member: `${now}:${Math.random()}` });
    pipeline.expire(key, windowSeconds);
    const results = await pipeline.exec();

    const count = (results[1] as number) ?? 0;
    const allowed = count < maxRequests;
    const remaining = Math.max(0, maxRequests - count - (allowed ? 1 : 0));

    return { allowed, remaining, resetIn: windowSeconds };
  } catch {
    // Fail open if Redis errors
    return { allowed: true, remaining: maxRequests, resetIn: 0 };
  }
}

/**
 * Daily credit budget tracker.
 * Increments a counter for today's sec-api calls.
 * Returns { allowed, used, budget }.
 */
export async function checkDailyBudget(
  creditsUsed: number = 1
): Promise<{ allowed: boolean; used: number; budget: number }> {
  const budget = parseInt(process.env.DAILY_CREDIT_BUDGET ?? "5000", 10);
  const store = await getRedis();
  if (!store) return { allowed: true, used: 0, budget };

  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const key = `scout:budget:${today}`;

  try {
    const current = ((await store.get(key)) as number) ?? 0;
    if (current >= budget) {
      return { allowed: false, used: current, budget };
    }

    await store.incrby(key, creditsUsed);
    await store.expire(key, 86400 * 2); // expire after 2 days

    return { allowed: true, used: current + creditsUsed, budget };
  } catch {
    return { allowed: true, used: 0, budget };
  }
}

/**
 * Increment daily budget counter after actual API calls.
 */
export async function recordCreditsUsed(credits: number): Promise<void> {
  const store = await getRedis();
  if (!store) return;

  const today = new Date().toISOString().slice(0, 10);
  const key = `scout:budget:${today}`;

  try {
    await store.incrby(key, credits);
    await store.expire(key, 86400 * 2);
  } catch {
    // best-effort
  }
}
