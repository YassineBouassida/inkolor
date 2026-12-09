// Fixed-window limit per key (usually the visitor's IP), kept in memory. Enough for one server
// process; several processes would need a shared store.

export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    /** Counts one hit; false when the key is over the limit. */
    take(key: string, now = Date.now()) {
      const current = windows.get(key);
      if (!current || current.resetAt <= now) {
        if (windows.size > 10_000) {
          for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
        }
        windows.set(key, { count: 1, resetAt: now + windowMs });
        return true;
      }
      current.count++;
      return current.count <= limit;
    },
  };
}

export function clientIp(headers: Headers) {
  return (
    headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "unknown"
  );
}
