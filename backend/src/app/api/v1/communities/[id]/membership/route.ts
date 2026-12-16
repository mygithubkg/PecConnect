import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { communityIdSchema } from "@/schemas/community";

function getId(request: Request): string {
  return communityIdSchema.parse(new URL(request.url).pathname.split("/").at(-2));
}

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `community-membership:user:${user.id}`);
  await enforceRateLimit("write", `community-membership:ip:${requestAddress(request)}`);
  const communityId = getId(request);
  const result = await supabase.from("community_members")
    .insert({ community_id: communityId, user_id: user.id, role: "member" })
    .select("community_id,user_id,role,joined_at")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "ALREADY_JOINED", "You are already a member of this community");
  const membership = assertSupabase(result);
  appCache.invalidatePrefix("communities:");
  appCache.invalidatePrefix(`member:${user.id}:shared:`);
  return Response.json(membership, { status: 201 });
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `community-membership:user:${user.id}`);
  await enforceRateLimit("write", `community-membership:ip:${requestAddress(request)}`);
  const communityId = getId(request);
  const result = await supabase.from("community_members")
    .delete()
    .eq("community_id", communityId)
    .eq("user_id", user.id)
    .select("community_id");
  const deleted = assertSupabase(result);
  if (!deleted?.length) throw new ApiError(404, "MEMBERSHIP_NOT_FOUND", "Community membership not found");
  appCache.invalidatePrefix("communities:");
  appCache.invalidatePrefix(`member:${user.id}:shared:`);
  return new Response(null, { status: 204 });
});
