/**
 * Caps how often something can be tried, e.g. MPIN guesses per user.
 *
 * Counts live in memory: production runs one API process, and a deploy only
 * resets the counters.
 */
export function createAttemptLimiter(options: {
  max: number;
  windowMs: number;
}) {
  const attempts = new Map<string, { count: number; resetAt: number }>();

  function dropExpired(now: number) {
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(key);
    }
  }

  return {
    /**
     * Records an attempt and returns whether it is allowed. Call it before
     * checking the secret, so parallel guesses can't slip past the limit.
     */
    take(key: string): boolean {
      const now = Date.now();
      if (attempts.size > 10_000) dropExpired(now);

      const entry = attempts.get(key);
      if (!entry || entry.resetAt <= now) {
        attempts.set(key, { count: 1, resetAt: now + options.windowMs });
        return true;
      }
      if (entry.count >= options.max) return false;
      entry.count += 1;
      return true;
    },
    /** Forgets past attempts, e.g. after a correct MPIN. */
    clear(key: string) {
      attempts.delete(key);
    },
  };
}
