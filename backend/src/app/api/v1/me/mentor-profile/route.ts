import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { mentorProfileSchema } from "@/schemas/mentor";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("mentor_profiles")
    .select("user_id,topics,bio_for_mentoring,session_length_minutes,timezone,is_accepting_requests,created_at,updated_at")
    .eq("user_id", user.id)
    .maybeSingle();
  return Response.json(assertSupabase(result));
});

export const PUT = withAuth(async (request, { supabase, user }) => {
  const input = await parseJson(request, mentorProfileSchema);
  const result = await supabase.from("mentor_profiles")
    .upsert({ user_id: user.id, ...input }, { onConflict: "user_id" })
    .select("user_id,topics,bio_for_mentoring,session_length_minutes,timezone,is_accepting_requests,created_at,updated_at")
    .single();
  if (result.error) throw new ApiError(500, "MENTOR_PROFILE_UPDATE_FAILED", "Unable to update the mentor profile");
  const profile = assertSupabase(result);
  const privacy = await supabase.from("privacy_settings")
    .update({ open_to_mentoring: input.is_accepting_requests })
    .eq("user_id", user.id);
  if (privacy.error) throw new ApiError(500, "MENTOR_PREFERENCE_UPDATE_FAILED", "Unable to update mentoring preferences");
  return Response.json(profile);
});

export const DELETE = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("mentor_profiles")
    .update({ is_accepting_requests: false })
    .eq("user_id", user.id)
    .select("user_id");
  assertSupabase(result);
  const privacy = await supabase.from("privacy_settings")
    .update({ open_to_mentoring: false })
    .eq("user_id", user.id);
  if (privacy.error) throw new ApiError(500, "MENTOR_PREFERENCE_UPDATE_FAILED", "Unable to update mentoring preferences");
  return new Response(null, { status: 204 });
});
