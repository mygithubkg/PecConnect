import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { mentorAvailabilityQuerySchema, mentorIdSchema } from "@/schemas/mentor";

export const GET = withAuth(async (request, { supabase }) => {
  const mentorId = mentorIdSchema.parse(new URL(request.url).pathname.split("/").at(-2));
  const { from, to } = mentorAvailabilityQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  let query = supabase.from("availability_slots")
    .select("id,starts_at,ends_at")
    .eq("mentor_id", mentorId)
    .eq("is_booked", false)
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(100);
  if (from) query = query.gte("starts_at", from);
  if (to) query = query.lte("starts_at", to);
  return Response.json({ items: assertSupabase(await query) });
}, { querySchema: mentorAvailabilityQuerySchema });
