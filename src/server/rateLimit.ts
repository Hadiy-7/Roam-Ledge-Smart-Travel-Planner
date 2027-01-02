/**
 * Lightweight, bounded in-memory sliding-window rate limiter.
 *
 * Note: In-memory limits are per-instance and best-effort. In horizontally scaled
 * or scale-to-zero deployments, each container maintains its own counters.
 */

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  maxKeys?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  timestamps: number[];
  lastSeen: number;
}

export class InMemoryRateLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, Bucket>();

  constructor(config: RateLimitConfig) {
    this.windowMs = Math.max(1000, config.windowMs);
    this.maxRequests = Math.max(1, config.maxRequests);
    this.maxKeys = Math.max(50, config.maxKeys ?? 1000);
  }

  check(rawKey: string, nowMs: number = Date.now()): RateLimitResult {
    const key = (rawKey || 'anonymous').slice(0, 128);
    const cutoff = nowMs - this.windowMs;

    this.pruneIfNeeded(cutoff);

    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxKeys) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) {
          this.buckets.delete(oldestKey);
        }
      }
      bucket = { timestamps: [], lastSeen: nowMs };
    } else {
      // Refresh LRU insertion order
      this.buckets.delete(key);
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    bucket.lastSeen = nowMs;

    if (bucket.timestamps.length >= this.maxRequests) {
      this.buckets.set(key, bucket);
      const oldestInWindow = bucket.timestamps[0] ?? nowMs;
      const retryMs = Math.max(1000, oldestInWindow + this.windowMs - nowMs);
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }

    bucket.timestamps.push(nowMs);
    this.buckets.set(key, bucket);

    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  clear(): void {
    this.buckets.clear();
  }

  get size(): number {
    return this.buckets.size;
  }

  private pruneIfNeeded(cutoff: number): void {
    if (this.buckets.size < Math.floor(this.maxKeys * 0.9)) {
      return;
    }
    for (const [k, b] of this.buckets) {
      if (b.lastSeen <= cutoff) {
        this.buckets.delete(k);
      }
    }
  }
}

export function extractClientKey(headers: {
  forwardedFor?: string | string[] | undefined;
  remoteAddress?: string | undefined;
}): string {
  const fwd = Array.isArray(headers.forwardedFor)
    ? headers.forwardedFor[0]
    : headers.forwardedFor;
  if (typeof fwd === 'string' && fwd.trim()) {
    const firstHop = fwd.split(',')[0]?.trim();
    if (firstHop) return firstHop.slice(0, 64);
  }
  if (typeof headers.remoteAddress === 'string' && headers.remoteAddress.trim()) {
    return headers.remoteAddress.trim().slice(0, 64);
  }
  return 'unknown';
}
