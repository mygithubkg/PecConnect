import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { eventUpdateSchema } from "@/schemas/phase-two";

const eventFields = "id,created_by,title,description,starts_at,ends_at,timezone,location,meeting_url,capacity,status,created_at,updated_at";

function getId(request: Request) {
  const id = new URL(request.url).pathname.split("/").at(-1);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Event ID is invalid");
  return id;
}

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `event:${user.id}`);
  const id = getId(request);
  const eventResult = await supabase.from("event_directory").select(eventFields).eq("id", id).eq("status", "published").maybeSingle();
  if (eventResult.error) throw new ApiError(500, "EVENT_LOOKUP_FAILED", "Unable to load the event");
  if (!eventResult.data) throw new ApiError(404, "EVENT_NOT_FOUND", "Event not found");
  const [rsvpResult, countResult] = await Promise.all([
    supabase.from("event_rsvps").select("status").eq("event_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("get_event_rsvp_counts", { p_event_ids: [id] }),
  ]);
  const rsvp = assertSupabase(rsvpResult);
  const counts = assertSupabase(countResult) ?? [];
  return Response.json({
    ...eventResult.data,
    my_rsvp: rsvp?.status ?? null,
    going_count: counts[0]?.going_count ?? 0,
  });
});

export const PATCH = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `event:${user.id}`);
  const input = await parseJson(request, eventUpdateSchema);
  const id = getId(request);
  const existing = await supabase.from("event_directory").select("id,created_by").eq("id", id).maybeSingle();
  if (existing.error) throw new ApiError(500, "EVENT_LOOKUP_FAILED", "Unable to load the event");
  if (!existing.data || existing.data.created_by !== user.id) throw new ApiError(404, "EVENT_NOT_FOUND", "Event not found");
  const result = await supabase.from("events").update(input).eq("id", id);
  if (result.error) throw new ApiError(500, "EVENT_UPDATE_FAILED", "Unable to update the event");
  const updated = await supabase.from("event_directory").select(eventFields).eq("id", id).maybeSingle();
  if (updated.error) throw new ApiError(500, "EVENT_LOOKUP_FAILED", "Unable to load the updated event");
  if (!updated.data) throw new ApiError(404, "EVENT_NOT_FOUND", "Event not found");
  return Response.json(updated.data);
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `event:${user.id}`);
  const id = getId(request);
  const existing = await supabase.from("event_directory").select("id,created_by").eq("id", id).maybeSingle();
  if (existing.error) throw new ApiError(500, "EVENT_LOOKUP_FAILED", "Unable to load the event");
  if (!existing.data || existing.data.created_by !== user.id) throw new ApiError(404, "EVENT_NOT_FOUND", "Event not found");
  const result = await supabase.from("events").delete().eq("id", id);
  if (result.error) throw new ApiError(500, "EVENT_DELETE_FAILED", "Unable to delete the event");
  return new Response(null, { status: 204 });
});
