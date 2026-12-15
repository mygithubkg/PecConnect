import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `recognition:${user.id}`);
  const memberId = new URL(request.url).pathname.split("/").at(-2);
  if (!memberId || !/^[0-9a-f-]{36}$/i.test(memberId)) throw new ApiError(400, "VALIDATION_ERROR", "Member ID is invalid");

  let reputation = 0;
  if (memberId === user.id) {
    const ownProfile = await supabase.from("profiles").select("reputation_points").eq("id", user.id).single();
    if (ownProfile.error) throw new ApiError(500, "RECOGNITION_LOOKUP_FAILED", "Unable to load your recognition");
    reputation = ownProfile.data.reputation_points;
  } else {
    const targetProfile = await supabase.from("member_directory").select("id,reputation_points").eq("id", memberId).maybeSingle();
    if (targetProfile.error) throw new ApiError(500, "RECOGNITION_LOOKUP_FAILED", "Unable to load member recognition");
    if (!targetProfile.data) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found");
    reputation = targetProfile.data.reputation_points;
  }

  const result = await supabase.from("profile_badges")
    .select("badge_code,earned_at,badge_catalog(code,title,description,points_required)")
    .eq("user_id", memberId)
    .order("earned_at", { ascending: false });
  if (result.error) throw new ApiError(500, "BADGES_LOOKUP_FAILED", "Unable to load member badges");
  const badges = (result.data ?? []).map((row) => ({
    ...row.badge_catalog,
    earned_at: row.earned_at,
  }));
  return Response.json({ reputation_points: reputation, badges });
});
