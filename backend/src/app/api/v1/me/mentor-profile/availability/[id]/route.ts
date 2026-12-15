import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { z } from "zod";

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const result = await supabase.from("availability_slots")
    .delete()
    .eq("id", id)
    .eq("mentor_id", user.id)
    .select("id");
  if (result.error?.code === "23503") throw new ApiError(409, "SLOT_HAS_BOOKING", "A slot with a booking cannot be deleted");
  const deleted = assertSupabase(result);
  if (!deleted?.length) throw new ApiError(404, "SLOT_NOT_FOUND", "Availability slot not found");
  return new Response(null, { status: 204 });
});
