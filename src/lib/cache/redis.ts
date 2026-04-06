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

/** Generate a deterministic cache key from a prefix and params */
export function cacheKey(prefix: string, params: unknown): string {
  // Sort object keys for deterministic serialization
  const str = JSON.stringify(params, Object.keys(params as Record<string, unknown>).sort());
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  }
  return `scout:${prefix}:${(h >>> 0).toString(36)}`;
}

/** Read from Redis cache */
export async function getFromCache<T>(key: string): Promise<T | null> {
  const store = await getRedis();
  if (!store) return null;
  try {
    const val = await store.get(key);
    if (val) {
      return typeof val === "string" ? JSON.parse(val) : (val as T);
    }
    return null;
  } catch (e: unknown) {
    console.warn("Redis read error:", (e instanceof Error ? e.message : String(e)).slice(0, 80));
    return null;
  }
}

/** Write to Redis cache with TTL */
export async function setInCache(
  key: string,
  data: unknown,
  ttlSeconds: number
): Promise<void> {
  const store = await getRedis();
  if (!store) return;
  try {
    await store.set(key, JSON.stringify(data), { ex: ttlSeconds });
  } catch (e: unknown) {
    console.warn("Redis write error:", (e instanceof Error ? e.message : String(e)).slice(0, 80));
  }
}

// Cache TTLs
export const CACHE_TTL = {
  SEARCH: 7 * 24 * 60 * 60, // 7 days for Form D search results
  AI_INTERPRET: 30 * 24 * 60 * 60, // 30 days for AI query interpretations
};
