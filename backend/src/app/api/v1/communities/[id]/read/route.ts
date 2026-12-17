import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseUuidSegment } from "@/services/chat";

export const POST = withAuth(async (request, { supabase, user }) => {
  const communityId = parseUuidSegment(request, -2, "Community ID");
  const nowIso = new Date().toISOString();

  const result = await supabase
    .from("community_members")
    .update({ last_read_at: nowIso })
    .eq("community_id", communityId)
    .eq("user_id", user.id)
    .select("community_id,last_read_at")
    .maybeSingle();
  const updated = assertSupabase(result);
  if (!updated) {
    throw new ApiError(404, "MEMBERSHIP_NOT_FOUND", "Join this community first");
  }

  appCache.invalidatePrefix(`communities:${user.id}:`);
  return Response.json(updated);
});
