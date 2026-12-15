import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { mentorIdSchema } from "@/schemas/mentor";

export const GET = withAuth(async (request, { supabase }) => {
  const mentorId = mentorIdSchema.parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await supabase.from("mentor_reviews")
    .select("id,booking_id,rating,comment,reviewer_id,created_at")
    .eq("mentor_id", mentorId)
    .order("created_at", { ascending: false })
    .limit(100);
  return Response.json({ items: assertSupabase(result) });
});
