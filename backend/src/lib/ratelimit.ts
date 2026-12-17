import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { ApiError } from "@/lib/errors";
import { getEnv } from "@/lib/env";

export type RateLimitGroup = "otp" | "write" | "write_new" | "chat" | "search" | "booking" | "report";

const policy: Record<RateLimitGroup, { requests: number; window: `${number} ${"s" | "m" | "h"}` }> = {
  otp: { requests: 5, window: "1 h" },
  write: { requests: 12, window: "1 m" },
  write_new: { requests: 5, window: "1 m" },
  chat: { requests: 30, window: "1 m" },
  search: { requests: 60, window: "1 m" },
  booking: { requests: 5, window: "1 h" },
  report: { requests: 5, window: "1 h" },
};

const limiters = new Map<RateLimitGroup, Ratelimit>();

function getLimiter(group: RateLimitGroup): Ratelimit {
  const existing = limiters.get(group);
  if (existing) return existing;
  const env = getEnv();
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    throw new ApiError(503, "RATE_LIMIT_UNAVAILABLE", "Rate limiting is not configured");
  }
  const redis = new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN });
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(policy[group].requests, policy[group].window),
    prefix: `pec-connect:${group}`,
    analytics: true,
  });
  limiters.set(group, limiter);
  return limiter;
}

export async function enforceRateLimit(group: RateLimitGroup, key: string): Promise<void> {
  assertLimit(await getLimiter(group).limit(key));
}

export function assertLimit(result: { success: boolean; reset: number }, now = Date.now()): void {
  if (!result.success) {
    const retryAfter = Math.max(1, Math.ceil((result.reset - now) / 1000));
    throw new ApiError(429, "RATE_LIMITED", "Too many requests", { retryAfter });
  }
}

export function requestAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
