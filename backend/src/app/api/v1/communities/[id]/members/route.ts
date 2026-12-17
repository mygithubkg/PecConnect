import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { communityMembersQuerySchema } from "@/schemas/community";
import { fallbackMemberProfile, hydrateMemberProfiles, parseUuidSegment } from "@/services/chat";

export const GET = withAuth(async (request, { supabase, user }) => {
  const communityId = parseUuidSegment(request, -2, "Community ID");
  const { q, limit, cursor } = parseQuery(request, communityMembersQuerySchema);

  const communityCheck = await supabase
    .from("communities")
    .select("id")
    .eq("id", communityId)
    .eq("is_archived", false)
    .maybeSingle();
  if (!assertSupabase(communityCheck)) {
    throw new ApiError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }

  let query = supabase
    .from("community_members")
    .select("user_id,role,joined_at")
    .eq("community_id", communityId)
    .order("user_id", { ascending: true });

  if (!q) {
    if (cursor) query = query.gt("user_id", cursor);
    query = query.limit(limit + 1);
    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > limit;
    const slice = rows.slice(0, limit);
    const profiles = await hydrateMemberProfiles(supabase, user.id, slice.map((item) => item.user_id));

    return Response.json({
      items: slice.map((row) => ({
        ...row,
        profile: profiles.get(row.user_id) ?? fallbackMemberProfile(row.user_id),
      })),
      nextCursor: hasMore ? slice[slice.length - 1]?.user_id ?? null : null,
    });
  }

  // Search within community members safely without PostgREST filter injection
  if (cursor) query = query.gt("user_id", cursor);
  const rows = assertSupabase(await query.limit(300)) ?? [];
  const profiles = await hydrateMemberProfiles(supabase, user.id, rows.map((item) => item.user_id));
  const needle = q.toLowerCase();
  const matched = rows
    .map((row) => ({
      ...row,
      profile: profiles.get(row.user_id) ?? fallbackMemberProfile(row.user_id),
    }))
    .filter(({ profile }) => {
      const haystacks = [
        profile.full_name,
        profile.username,
        profile.headline,
        profile.branch,
        profile.current_company,
        profile.current_role,
      ];
      return haystacks.some((value) => value?.toLowerCase().includes(needle));
    });

  const hasMore = matched.length > limit;
  const items = matched.slice(0, limit);
  return Response.json({
    items,
    nextCursor: hasMore ? items[items.length - 1]?.user_id ?? null : null,
  });
}, { querySchema: communityMembersQuerySchema });
