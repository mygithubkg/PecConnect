import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { bookingTransitionSchema } from "@/schemas/booking";
import { assertBookingTransition } from "@/services/booking-state";
import { z } from "zod";

export const POST = withAuth(async (request, { user }) => {
  await enforceRateLimit("booking", `transition:${user.id}`);
  const pathParts = new URL(request.url).pathname.split("/");
  const bookingId = z.string().uuid().parse(pathParts[pathParts.length - 2]);
  const input = await parseJson(request, bookingTransitionSchema);
  const admin = createAdminClient();
  const currentResult = await admin.from("bookings")
    .select("id,mentee_id,mentor_id,status")
    .eq("id", bookingId)
    .maybeSingle();
  const booking = assertSupabase(currentResult);
  if (!booking) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");
  assertBookingTransition({
    current: booking.status,
    next: input.status,
    actorId: user.id,
    menteeId: booking.mentee_id,
    mentorId: booking.mentor_id,
    declineReason: input.decline_reason,
  });
  const result = await admin.rpc("transition_booking", {
    p_booking_id: bookingId,
    p_actor_id: user.id,
    p_target_status: input.status,
    p_reason: input.decline_reason,
    p_meeting_link: input.meeting_link ?? null,
  });
  if (result.error) {
    if (result.error.message.includes("Booking not found")) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");
    throw new ApiError(409, "INVALID_BOOKING_TRANSITION", "This booking cannot transition to the requested status");
  }
  return Response.json(assertSupabase(result));
});
