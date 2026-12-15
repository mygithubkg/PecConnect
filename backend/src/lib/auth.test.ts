import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { assertProfileAccess, type Profile } from "@/lib/auth";
import { validateQuery } from "@/lib/schemas";
import { memberListQuerySchema } from "@/schemas/members";

const activeMember: Profile = {
  id: "member-1",
  full_name: "Test Member",
  role: "member",
  status: "active",
  is_verified: false,
  onboarding_completed: false,
  created_at: "2025-01-01T00:00:00.000Z",
};

describe("profile authorization", () => {
  it("allows an unverified user to read their own profile but blocks protected endpoints", () => {
    const ownProfile = new Request("https://api.example.test/api/v1/me");
    expect(() => assertProfileAccess(activeMember, ownProfile)).not.toThrow();
    const directory = new Request("https://api.example.test/api/v1/members");
    expect(() => assertProfileAccess(activeMember, directory)).toThrow(ApiError);
  });

  it("blocks suspended and banned accounts even on otherwise allowed routes", () => {
    const request = new Request("https://api.example.test/api/v1/me");
    expect(() => assertProfileAccess({ ...activeMember, status: "suspended" }, request))
      .toThrow(expect.objectContaining({ code: "ACCOUNT_SUSPENDED" }));
    expect(() => assertProfileAccess({ ...activeMember, status: "banned" }, request))
      .toThrow(expect.objectContaining({ code: "ACCOUNT_BANNED" }));
  });
});

describe("query validation", () => {
  it("rejects query parameters unless the route supplies a schema", () => {
    const request = new Request("https://api.example.test/api/v1/me?unexpected=true");
    expect(() => validateQuery(request)).toThrow(expect.objectContaining({
      code: "VALIDATION_ERROR",
      status: 400,
    }));
    const repeated = new Request("https://api.example.test/api/v1/members?limit=5&limit=10");
    expect(() => validateQuery(repeated, memberListQuerySchema)).toThrow(expect.objectContaining({
      code: "VALIDATION_ERROR",
    }));
  });

  it("validates and normalizes parameters using the route schema", () => {
    const request = new Request("https://api.example.test/api/v1/members?limit=5");
    expect(validateQuery(request, memberListQuerySchema)).toMatchObject({ limit: 5 });
    const unknown = new Request("https://api.example.test/api/v1/members?unknown=value");
    expect(() => validateQuery(unknown, memberListQuerySchema)).toThrow();
  });
});
