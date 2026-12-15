import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { bookingCreateSchema } from "@/schemas/booking";
import { isNewAccount } from "@/services/content-filter";

export const POST = withAuth(async (request, { user, profile }) => {
  await enforceRateLimit("booking", `user:${user.id}`);
  if (isNewAccount(profile.created_at)) await enforceRateLimit("write_new", `booking:new:${user.id}`);
  const input = await parseJson(request, bookingCreateSchema);
  const result = await createAdminClient().rpc("create_booking", {
    p_mentee_id: user.id,
    p_mentor_id: input.mentor_id,
    p_slot_id: input.slot_id,
    p_topic: input.topic,
    p_message: input.message,
  });
  if (result.error) {
    const message = result.error.message;
    if (message.includes("Cannot book yourself")) throw new ApiError(400, "SELF_BOOKING", "You cannot book yourself");
    if (message.includes("Slot is unavailable")) throw new ApiError(409, "SLOT_UNAVAILABLE", "The requested slot is no longer available");
    if (message.includes("Mentor capacity reached") || message.includes("Pending request limit reached")) {
      throw new ApiError(409, "BOOKING_LIMIT_REACHED", "A booking limit has been reached");
    }
    if (message.includes("Mentor is unavailable")) throw new ApiError(404, "MENTOR_NOT_FOUND", "Mentor is unavailable");
    throw new ApiError(500, "BOOKING_FAILED", "Unable to create the booking request");
  }
  return Response.json(assertSupabase(result), { status: 201 });
});
