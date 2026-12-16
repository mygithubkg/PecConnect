import { randomUUID } from "node:crypto";
import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { eventCreateSchema, eventListQuerySchema } from "@/schemas/phase-two";

const eventFields = "id,created_by,title,description,starts_at,ends_at,timezone,location,meeting_url,capacity,status,created_at,updated_at";

export const GET = withAuth(async (request, { supabase, user }) => {
  const filters = parseQuery(request, eventListQuerySchema);
  const queryKey = new URL(request.url).searchParams.toString();
  const payload = await appCache.getOrSet(`events:${user.id}:${queryKey}`, 20_000, async () => {
    await enforceRateLimit("search", `events:${user.id}`);
    let query = supabase.from("event_directory").select(eventFields).eq("status", "published")
      .gte("ends_at", filters.from ?? new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(filters.limit + 1);
    if (filters.q) query = query.ilike("title", `%${filters.q}%`);
    if (filters.cursor) query = query.gt("starts_at", filters.cursor);
    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > filters.limit;
    const items = rows.slice(0, filters.limit);
    if (!items.length) return { items: [], nextCursor: null };
    const eventIds = items.map((event) => event.id);
    const [rsvpResult, countResult] = await Promise.all([
      supabase.from("event_rsvps").select("event_id,status").eq("user_id", user.id).in("event_id", eventIds),
      supabase.rpc("get_event_rsvp_counts", { p_event_ids: eventIds }),
    ]);
    const rsvps = assertSupabase(rsvpResult) ?? [];
    const counts = assertSupabase(countResult) ?? [];
    const ownStatus = new Map<string, string>(rsvps.map((rsvp: { event_id: string; status: string }) => [rsvp.event_id, rsvp.status]));
    const goingCount = new Map<string, number>(counts.map((row: { event_id: string; going_count: number }) => [row.event_id, row.going_count]));
    return {
      items: items.map((event) => ({
        ...event,
        my_rsvp: ownStatus.get(event.id) ?? null,
        going_count: goingCount.get(event.id) ?? 0,
      })),
      nextCursor: hasMore ? items[items.length - 1]?.starts_at ?? null : null,
    };
  });
  return Response.json(payload);
}, { querySchema: eventListQuerySchema });

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `events:${user.id}`);
  const input = await parseJson(request, eventCreateSchema);
  const id = randomUUID();
  const result = await supabase.from("events").insert({ ...input, id, created_by: user.id });
  if (result.error?.code === "23514") throw new ApiError(400, "EVENT_INVALID", "Event details are not valid");
  assertSupabase(result);
  const event = await supabase.from("event_directory").select(eventFields).eq("id", id).single();
  if (event.error) throw new ApiError(500, "EVENT_LOOKUP_FAILED", "Event was published but could not be loaded");
  appCache.invalidatePrefix("events:");
  appCache.invalidatePrefix("home:");
  return Response.json(event.data, { status: 201 });
});
