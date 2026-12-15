import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { assertLimit } from "@/lib/ratelimit";

describe("distributed rate-limit result handling", () => {
  it("allows requests within the Upstash window", () => {
    expect(() => assertLimit({ success: true, reset: 10_000 }, 1_000)).not.toThrow();
  });

  it("returns a 429 with a positive Retry-After for over-limit requests", () => {
    try {
      assertLimit({ success: false, reset: 4_500 }, 1_000);
      throw new Error("Expected rate-limit rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 429, code: "RATE_LIMITED", details: { retryAfter: 4 } });
    }
  });
});
