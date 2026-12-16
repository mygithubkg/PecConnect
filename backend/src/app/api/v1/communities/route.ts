import { withAuth, withRole } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { communityCreateSchema } from "@/schemas/community";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const payload = await appCache.getOrSet(`communities:${user.id}`, 45_000, async () => {
    const result = await supabase.from("communities")
      .select("id,name,slug,description,type,visibility,created_by,created_at")
      .eq("is_archived", false)
      .order("name");
    return { items: assertSupabase(result) };
  });
  return Response.json(payload);
});

export const POST = withRole(["moderator", "admin"], async (request, { user }) => {
  const input = await parseJson(request, communityCreateSchema);
  const admin = createAdminClient();
  const result = await admin.rpc("create_community", {
    p_name: input.name,
    p_slug: input.slug,
    p_description: input.description,
    p_type: input.type,
    p_visibility: input.visibility,
    p_created_by: user.id,
  });
  if (result.error?.code === "23505") throw new ApiError(409, "SLUG_TAKEN", "That community slug is already in use");
  const community = assertSupabase(result);
  if (!community) throw new ApiError(500, "COMMUNITY_CREATE_FAILED", "Unable to create the community");
  appCache.invalidatePrefix("communities:");
  return Response.json(community, { status: 201 });
});
