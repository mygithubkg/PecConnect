import { ApiError } from "@/lib/errors";

export type BookingStatus = "requested" | "accepted" | "declined" | "cancelled" | "completed" | "no_show";
export type BookingTransition = {
  current: BookingStatus;
  next: BookingStatus;
  actorId: string;
  menteeId: string;
  mentorId: string;
  declineReason?: string;
};

export function assertBookingTransition(input: BookingTransition): void {
  const { current, next, actorId, menteeId, mentorId, declineReason } = input;
  const allowed =
    (current === "requested" && (next === "accepted" || next === "declined") && actorId === mentorId) ||
    (current === "requested" && next === "cancelled" && actorId === menteeId) ||
    (current === "accepted" && next === "cancelled" && (actorId === menteeId || actorId === mentorId)) ||
    (current === "accepted" && (next === "completed" || next === "no_show") && actorId === mentorId);
  if (!allowed) throw new ApiError(409, "INVALID_BOOKING_TRANSITION", "This booking cannot transition to the requested status");
  if (next === "declined" && !declineReason?.trim()) {
    throw new ApiError(400, "DECLINE_REASON_REQUIRED", "A reason is required when declining a booking");
  }
}
