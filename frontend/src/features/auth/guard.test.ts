import { describe, expect, it } from "vitest";
import { profileSchema } from "@/lib/api/models";
import { getAccessRedirect, getAccessRoute } from "./guard";
import type { ConsentRecord } from "./types";

const consents: ConsentRecord[] = [
  { document_type: "terms", version: "1.0" },
  { document_type: "privacy", version: "1.0" },
];

function makeProfile(overrides: Record<string, unknown> = {}) {
  return profileSchema.parse({
    id: "00000000-0000-4000-8000-000000000001",
    full_name: "PEC Member",
    avatar_url: null,
    headline: null,
    bio: null,
    member_type: "alumni",
    alumni_category: null,
    branch: "Computer Science",
    degree: "B.Tech",
    admission_year: 2018,
    graduation_year: 2022,
    current_year: null,
    current_company: null,
    current_role: null,
    industry: null,
    city: null,
    country: null,
    skills: [],
    interests: [],
    linkedin_url: null,
    is_verified: true,
    verification_method: "pec_email",
    verified_at: "2025-01-01T00:00:00.000Z",
    role: "member",
    status: "active",
    onboarding_completed: true,
    last_seen_at: null,
    reputation_points: 0,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
    ...overrides,
  });
}

describe("getAccessRoute", () => {
  it("requires both current consent versions before verification", () => {
    expect(getAccessRoute(null, [consents[0]], "1.0", "1.0")).toBe("/onboarding/consent");
  });

  it("routes through verification and onboarding before the home page", () => {
    expect(getAccessRoute(null, consents, "1.0", "1.0")).toBe("/verify");
    expect(getAccessRoute(makeProfile({ is_verified: true, onboarding_completed: false }), consents, "1.0", "1.0"))
      .toBe("/onboarding");
    expect(getAccessRoute(makeProfile(), consents, "1.0", "1.0")).toBe("/home");
  });
});

describe("getAccessRedirect", () => {
  it("allows workspace routes after the access gates are complete", () => {
    expect(getAccessRedirect("/settings", "/home")).toBeNull();
    expect(getAccessRedirect("/directory", "/home")).toBeNull();
  });

  it("redirects completed users away from gate pages", () => {
    expect(getAccessRedirect("/onboarding", "/home")).toBe("/home");
  });

  it("sends users to required gates and keeps them there", () => {
    expect(getAccessRedirect("/home", "/verify")).toBe("/verify");
    expect(getAccessRedirect("/verify", "/verify")).toBeNull();
  });
});
