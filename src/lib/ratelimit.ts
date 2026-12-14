/**
 * In-process rate limiting.
 *
 * Monthly quotas (authoritative, in Postgres/JSON) are enforced separately in
 * `usage.ts`. This module adds a cheap per-key requests-per-minute ceiling so a
 * runaway agent loop cannot burn a month's quota in ten seconds.
 *
 * Note: on multi-instance serverless deployments each instance keeps its own
 * window, so the effective limit is `limit × instances`. The monthly quota is the
 * hard ceiling and is always consistent. Swap in Upstash Redis if you need a
 * globally exact RPM limit.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const globalForLimiter = globalThis as unknown as { __tactBuckets?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = globalForLimiter.__tactBuckets ?? new Map();
globalForLimiter.__tactBuckets = buckets;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  identifier: string,
  limit: number,
  windowMs = 60_000,
  now = Date.now(),
): RateLimitResult {
  prune(now);
  const existing = buckets.get(identifier);
  if (!existing || existing.resetAt <= now) {
    const bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(identifier, bucket);
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetAt: bucket.resetAt,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }
  existing.count += 1;
  const allowed = existing.count <= limit;
  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Give one unit back to a window, for a request that turned out to cost
 * nothing (an answer served from cache). Never goes below zero, and does
 * nothing when the window is gone.
 */
export function refundRateLimit(identifier: string, now = Date.now()): void {
  const bucket = buckets.get(identifier);
  if (bucket && bucket.resetAt > now && bucket.count > 0) bucket.count -= 1;
}

function prune(now: number): void {
  if (buckets.size < 5_000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Test seam: drop all counters. */
export function resetRateLimits(): void {
  buckets.clear();
}
