import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { resolveMemberId, toBaseUsername } from "@/lib/username";

export const GET = withAuth(async (request, { supabase, user, profile }) => {
  const rawIdentifier = decodeURIComponent(new URL(request.url).pathname.split("/").at(-2) ?? "");
  if (!rawIdentifier) throw new ApiError(400, "VALIDATION_ERROR", "Member identifier is required");

  const payload = await appCache.getOrSet(`member:${user.id}:recognition:${rawIdentifier.toLowerCase()}`, 25_000, async () => {
    await enforceRateLimit("search", `recognition:${user.id}`);
    let memberId = await resolveMemberId(supabase, user.id, rawIdentifier);
    if (!memberId && rawIdentifier.toLowerCase() === toBaseUsername(profile.full_name)) {
      memberId = user.id;
    }
    if (!memberId) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found");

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
    return { reputation_points: reputation, badges };
  });

  return Response.json(payload);
});
