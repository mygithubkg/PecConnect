import { describe, expect, it } from "vitest";
import { memberProfileHref, memberProfileSlug, toBaseUsername } from "./username";

describe("username helpers", () => {
  it("builds lowercase hyphenated LinkedIn-style usernames without random numbers", () => {
    expect(toBaseUsername("Aarav Sharma")).toBe("aarav-sharma");
    expect(toBaseUsername("  Riya K. Gupta ")).toBe("riya-k-gupta");
    expect(toBaseUsername("Home")).toBe("home-pec");
  });

  it("prefers server-assigned username and falls back cleanly", () => {
    expect(memberProfileSlug({ id: "uuid-1", full_name: "Aarav Sharma", username: "aarav-sharma-2" })).toBe("aarav-sharma-2");
    expect(memberProfileHref({ id: "uuid-1", full_name: "Aarav Sharma" })).toBe("/aarav-sharma");
    expect(memberProfileHref({ id: "uuid-1", full_name: null })).toBe("/uuid-1");
  });
});
