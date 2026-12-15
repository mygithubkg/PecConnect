import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { assertBookingTransition } from "@/services/booking-state";

const participants = { menteeId: "mentee", mentorId: "mentor" };

describe("booking state machine", () => {
  it("allows mentor acceptance and mentee cancellation", () => {
    expect(() => assertBookingTransition({
      current: "requested", next: "accepted", actorId: "mentor", ...participants,
    })).not.toThrow();
    expect(() => assertBookingTransition({
      current: "requested", next: "cancelled", actorId: "mentee", ...participants,
    })).not.toThrow();
  });

  it("rejects transitions by the wrong participant and transitions from terminal states", () => {
    expect(() => assertBookingTransition({
      current: "requested", next: "accepted", actorId: "mentee", ...participants,
    })).toThrow(ApiError);
    expect(() => assertBookingTransition({
      current: "completed", next: "cancelled", actorId: "mentee", ...participants,
    })).toThrow(ApiError);
  });

  it("requires a reason to decline", () => {
    expect(() => assertBookingTransition({
      current: "requested", next: "declined", actorId: "mentor", ...participants,
    })).toThrow("A reason is required");
  });
});
