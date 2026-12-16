import { describe, expect, it, vi } from "vitest";
import { LocalCache } from "@/lib/cache";
import { isUuid, toBaseUsername } from "@/lib/username";
import { memberListQuerySchema } from "@/schemas/members";

describe("LocalCache", () => {
  it("stores, expires, and invalidates entries by prefix", () => {
    const cache = new LocalCache(10);
    cache.set("home:user-1", { ok: true }, 1000, 100);
    cache.set("home:user-2", { ok: true }, 1000, 100);
    cache.set("posts:all", { ok: true }, 1000, 100);

    expect(cache.get("home:user-1", 500)).toEqual({ ok: true });
    expect(cache.get("home:user-1", 1200)).toBeUndefined();

    cache.invalidatePrefix("home:");
    expect(cache.get("home:user-2", 500)).toBeUndefined();
    expect(cache.get("posts:all", 500)).toEqual({ ok: true });
  });

  it("coalesces concurrent getOrSet calls for the same key", async () => {
    const cache = new LocalCache(10);
    const loader = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { count: 42 };
    });

    const [a, b, c] = await Promise.all([
      cache.getOrSet("shared-key", 5000, loader),
      cache.getOrSet("shared-key", 5000, loader),
      cache.getOrSet("shared-key", 5000, loader),
    ]);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ count: 42 });
    expect(b).toEqual({ count: 42 });
    expect(c).toEqual({ count: 42 });
  });
});

describe("toBaseUsername", () => {
  it("formats full names as clean lowercase hyphenated slugs without random numbers", () => {
    expect(toBaseUsername("Aarav Sharma")).toBe("aarav-sharma");
    expect(toBaseUsername("  Dr. Riya K. Gupta  ")).toBe("dr-riya-k-gupta");
    expect(toBaseUsername("Élodie N'Diaye")).toBe("elodie-n-diaye");
  });

  it("guards reserved workspace route names", () => {
    expect(toBaseUsername("Home")).toBe("home-pec");
    expect(toBaseUsername("Admin")).toBe("admin-pec");
  });

  it("recognizes UUIDs accurately", () => {
    expect(isUuid("00000000-0000-4000-8000-000000000001")).toBe(true);
    expect(isUuid("aarav-sharma")).toBe(false);
  });
});

describe("memberListQuerySchema", () => {
  it("parses exclude_self boolean query flags", () => {
    expect(memberListQuerySchema.parse({ open_to_mentoring: "true", exclude_self: "true" })).toMatchObject({
      open_to_mentoring: true,
      exclude_self: true,
    });
  });
});
