import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { mentorIdSchema } from "@/schemas/mentor";

export const GET = withAuth(async (request, { supabase }) => {
  const mentorId = mentorIdSchema.parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await supabase.from("mentor_stats")
    .select("user_id,average_rating,sessions_completed,response_rate,helpful_answers")
    .eq("user_id", mentorId)
    .maybeSingle();
  return Response.json(assertSupabase(result));
});
