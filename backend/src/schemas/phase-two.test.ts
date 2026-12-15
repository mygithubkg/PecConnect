import { describe, expect, it } from "vitest";
import {
  eventCreateSchema,
  experienceCreateSchema,
  resumeReviewCreateSchema,
  startupCreateSchema,
} from "@/schemas/phase-two";

describe("Phase 2 request schemas", () => {
  it("rejects events whose end time is not after the start", () => {
    const result = eventCreateSchema.safeParse({
      title: "PEC alumni meetup",
      description: "An evening to meet alumni and current students.",
      starts_at: "2027-01-20T12:00:00.000Z",
      ends_at: "2027-01-20T11:00:00.000Z",
      timezone: "Asia/Kolkata",
      location: "Chandigarh",
    });

    expect(result.success).toBe(false);
  });

  it("requires secure startup and meeting links", () => {
    const startup = startupCreateSchema.safeParse({
      name: "PEC Labs",
      tagline: "Research tools",
      description: "Building tools for practical engineering research.",
      industry: "Education",
      stage: "idea",
      website: "http://example.test",
      looking_for: [],
    });
    const event = eventCreateSchema.safeParse({
      title: "PEC alumni meetup",
      description: "An evening to meet alumni and current students.",
      starts_at: "2027-01-20T12:00:00.000Z",
      ends_at: "2027-01-20T13:00:00.000Z",
      timezone: "Asia/Kolkata",
      meeting_url: "http://example.test",
    });

    expect(startup.success).toBe(false);
    expect(event.success).toBe(false);
  });

  it("enforces experience content limits and user-owned resume paths", () => {
    expect(experienceCreateSchema.safeParse({
      category: "interview",
      company: "PEC Labs",
      role_title: "Engineer",
      title: "Interview notes",
      body: "Too short",
      tags: [],
      is_anonymous: false,
    }).success).toBe(false);

    expect(resumeReviewCreateSchema.safeParse({
      resume_path: "../other-user/resume.pdf",
      request_message: "",
    }).success).toBe(false);
  });
});
