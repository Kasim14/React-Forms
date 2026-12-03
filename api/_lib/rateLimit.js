/**
 * Best-effort in-memory rate limiter.
 * ⚠️ Each serverless instance has its own memory, and instances start and stop,
 * so this slows down simple abuse but is NOT a hard guarantee.
 * (For a hard limit, use Vercel Firewall rate-limiting rules; see Phase 7.)
 */
const buckets = new Map(); // key → timestamps of recent hits
const MAX_KEYS = 5000; // keep memory bounded

/** Records a hit and returns true if `key` is over `limit` hits within `windowMs`. */
export function isRateLimited(key, { limit, windowMs }) {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((time) => now - time < windowMs);

  if (recent.length >= limit) {
    buckets.set(key, recent);
    return true;
  }

  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > MAX_KEYS) buckets.delete(buckets.keys().next().value); // drop the oldest key
  return false;
}

export function resetRateLimit(key) {
  buckets.delete(key);
}

/** The visitor's IP address. Vercel sets x-forwarded-for itself, so it can be trusted there. */
export function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const first = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "";
  return first || req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
}