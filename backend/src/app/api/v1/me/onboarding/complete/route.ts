import { invalidateAuthCache, withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { onboardingCompleteSchema } from "@/schemas/me";

export const POST = withAuth(async (request, { supabase, user }) => {
  await parseJson(request, onboardingCompleteSchema);
  const profileResult = await supabase.from("profiles")
    .select("full_name,member_type,branch,degree,graduation_year,current_year")
    .eq("id", user.id)
    .single();
  const profile = assertSupabase(profileResult);
  if (!profile?.full_name || !profile.member_type || !profile.branch || !profile.degree) {
    throw new ApiError(400, "PROFILE_INCOMPLETE", "Add your name, member type, branch, and degree first");
  }
  if (profile.member_type === "alumni" && !profile.graduation_year) {
    throw new ApiError(400, "GRADUATION_YEAR_REQUIRED", "Graduation year is required for alumni profiles");
  }
  if (profile.member_type === "student" && !profile.current_year) {
    throw new ApiError(400, "CURRENT_YEAR_REQUIRED", "Current year is required for student profiles");
  }
  const result = await supabase.from("profiles")
    .update({ onboarding_completed: true })
    .eq("id", user.id)
    .select("onboarding_completed")
    .single();
  const data = assertSupabase(result);
  invalidateAuthCache(user.id);
  return Response.json(data);
});
