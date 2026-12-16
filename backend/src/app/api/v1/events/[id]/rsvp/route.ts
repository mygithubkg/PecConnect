import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { eventRsvpSchema } from "@/schemas/phase-two";

export const POST = withAuth(async (request, { user }) => {
  await enforceRateLimit("write", `event-rsvp:${user.id}`);
  const eventId = new URL(request.url).pathname.split("/").at(-2);
  if (!eventId || !/^[0-9a-f-]{36}$/i.test(eventId)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Event ID is invalid");
  }
  const { status } = await parseJson(request, eventRsvpSchema);
  const result = await createAdminClient().rpc("rsvp_for_event", {
    p_event_id: eventId,
    p_user_id: user.id,
    p_status: status,
  });
  if (result.error?.message.includes("full")) throw new ApiError(409, "EVENT_FULL", "This event has reached capacity");
  if (result.error?.message.includes("no longer accepting")) throw new ApiError(409, "EVENT_CLOSED", "This event is no longer accepting RSVPs");
  if (result.error) throw new ApiError(500, "EVENT_RSVP_FAILED", "Unable to update your RSVP");
  const rsvp = assertSupabase(result);
  appCache.invalidatePrefix("events:");
  appCache.invalidatePrefix("home:");
  return Response.json(rsvp);
});
