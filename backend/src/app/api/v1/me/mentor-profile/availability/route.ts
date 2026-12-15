import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { availabilitySlotSchema } from "@/schemas/mentor";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("availability_slots")
    .select("id,starts_at,ends_at,is_booked")
    .eq("mentor_id", user.id)
    .order("starts_at");
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  const input = await parseJson(request, availabilitySlotSchema);
  const result = await supabase.from("availability_slots")
    .insert({ ...input, mentor_id: user.id })
    .select("id,starts_at,ends_at,is_booked")
    .single();
  if (result.error?.code === "23P01") throw new ApiError(409, "SLOT_OVERLAP", "Availability slots cannot overlap");
  return Response.json(assertSupabase(result), { status: 201 });
});
