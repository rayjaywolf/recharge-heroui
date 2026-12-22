import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAttemptLimiter } from "@repo/server/attempt-limiter";

describe("createAttemptLimiter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks after the maximum and recovers when the window ends", () => {
    const limiter = createAttemptLimiter({ max: 2, windowMs: 1000 });
    expect(limiter.take("a")).toBe(true);
    expect(limiter.take("a")).toBe(true);
    expect(limiter.take("a")).toBe(false);
    expect(limiter.take("b")).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(limiter.take("a")).toBe(true);
  });

  it("starts over after clear", () => {
    const limiter = createAttemptLimiter({ max: 1, windowMs: 1000 });
    limiter.take("a");
    expect(limiter.take("a")).toBe(false);
    limiter.clear("a");
    expect(limiter.take("a")).toBe(true);
  });
});
