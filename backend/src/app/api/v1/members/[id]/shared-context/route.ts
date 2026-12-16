import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { resolveMemberId, toBaseUsername } from "@/lib/username";

export const GET = withAuth(async (request, { supabase, user, profile }) => {
  const rawIdentifier = decodeURIComponent(new URL(request.url).pathname.split("/").at(-2) ?? "");
  if (!rawIdentifier) throw new ApiError(400, "VALIDATION_ERROR", "Member identifier is required");

  const payload = await appCache.getOrSet(`member:${user.id}:shared:${rawIdentifier.toLowerCase()}`, 25_000, async () => {
    await enforceRateLimit("search", `shared-context:${user.id}`);
    let memberId = await resolveMemberId(supabase, user.id, rawIdentifier);
    if (!memberId && rawIdentifier.toLowerCase() === toBaseUsername(profile.full_name)) {
      memberId = user.id;
    }
    if (!memberId) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found");
    if (memberId === user.id) return { same_branch: false, same_batch: false, shared_communities: [] };

    const [viewerResult, targetResult, viewerMemberships, targetMemberships] = await Promise.all([
      supabase.from("profiles").select("branch,graduation_year").eq("id", user.id).single(),
      supabase.from("member_directory").select("id,branch,graduation_year").eq("id", memberId).maybeSingle(),
      supabase.from("community_members").select("community_id").eq("user_id", user.id),
      supabase.from("community_members").select("community_id").eq("user_id", memberId),
    ]);
    if (viewerResult.error) throw new ApiError(500, "PROFILE_LOOKUP_FAILED", "Unable to load your profile context");
    if (targetResult.error) throw new ApiError(500, "MEMBER_LOOKUP_FAILED", "Unable to load shared member context");
    if (!targetResult.data) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found");

    const viewerMembershipRows = assertSupabase(viewerMemberships) ?? [];
    const targetMembershipRows = assertSupabase(targetMemberships) ?? [];
    const viewerCommunityIds = new Set(viewerMembershipRows.map((item) => item.community_id));
    const sharedIds = [...new Set(targetMembershipRows.map((item) => item.community_id)
      .filter((communityId) => viewerCommunityIds.has(communityId)))];
    const communities = sharedIds.length
      ? await supabase.from("communities").select("id,name,slug").in("id", sharedIds).eq("is_archived", false)
      : { data: [], error: null };
    if (communities.error) throw new ApiError(500, "COMMUNITY_CONTEXT_FAILED", "Unable to load shared communities");

    return {
      same_branch: Boolean(viewerResult.data.branch && viewerResult.data.branch === targetResult.data.branch),
      same_batch: Boolean(viewerResult.data.graduation_year && viewerResult.data.graduation_year === targetResult.data.graduation_year),
      shared_communities: communities.data ?? [],
    };
  });

  return Response.json(payload);
});
