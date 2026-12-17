import { withAuth, withRole } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase, isMissingDatabaseObjectError } from "@/lib/errors";
import { parseJson, parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { communitiesListQuerySchema, communityCreateSchema } from "@/schemas/community";

export const GET = withAuth(async (request, { supabase, user, profile }) => {
  const filters = parseQuery(request, communitiesListQuerySchema);
  const includeArchived = Boolean(filters.include_archived && profile.role === "admin");

  const payload = await appCache.getOrSet(
    `communities:${user.id}:${includeArchived ? "all" : "active"}`,
    10_000,
    async () => {
      if (includeArchived) {
        const admin = createAdminClient();
        const [communitiesRes, membershipsRes] = await Promise.all([
          admin
            .from("communities")
            .select("id,name,slug,description,type,visibility,created_by,is_archived,created_at")
            .order("name"),
          admin.from("community_members").select("community_id,user_id"),
        ]);
        const communities = assertSupabase(communitiesRes) ?? [];
        const memberships = assertSupabase(membershipsRes) ?? [];
        const counts = new Map<string, number>();
        const joined = new Set<string>();
        for (const row of memberships) {
          counts.set(row.community_id, (counts.get(row.community_id) ?? 0) + 1);
          if (row.user_id === user.id) joined.add(row.community_id);
        }
        return {
          items: communities.map((community) => ({
            ...community,
            is_member: joined.has(community.id),
            member_count: counts.get(community.id) ?? 0,
            unread_count: 0,
            last_message_at: null,
          })),
        };
      }

      const result = await supabase.rpc("get_communities_overview");
      if (isMissingDatabaseObjectError(result.error)) {
        const [communitiesRes, membershipsRes] = await Promise.all([
          supabase
            .from("communities")
            .select("id,name,slug,description,type,visibility,created_by,is_archived,created_at")
            .eq("is_archived", false)
            .order("name"),
          supabase.from("community_members").select("community_id,user_id"),
        ]);
        const communities = assertSupabase(communitiesRes) ?? [];
        const memberships = assertSupabase(membershipsRes) ?? [];
        const counts = new Map<string, number>();
        const joined = new Set<string>();
        for (const row of memberships) {
          counts.set(row.community_id, (counts.get(row.community_id) ?? 0) + 1);
          if (row.user_id === user.id) joined.add(row.community_id);
        }
        return {
          items: communities.map((community) => ({
            ...community,
            is_member: joined.has(community.id),
            member_count: counts.get(community.id) ?? 0,
            unread_count: 0,
            last_message_at: null,
          })),
          schema_ready: false,
        };
      }

      const items = assertSupabase(result) ?? [];
      return {
        items: items.map((item: Record<string, unknown>) => ({
          ...item,
          member_count: Number(item.member_count ?? 0),
          unread_count: Number(item.unread_count ?? 0),
        })),
        schema_ready: true,
      };
    },
  );
  return Response.json(payload);
}, { querySchema: communitiesListQuerySchema });

export const POST = withRole(["admin"], async (request, { user }) => {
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
  if (result.error?.code === "23505") {
    throw new ApiError(409, "SLUG_TAKEN", "That community slug is already in use");
  }
  const community = assertSupabase(result);
  if (!community) throw new ApiError(500, "COMMUNITY_CREATE_FAILED", "Unable to create the community");
  appCache.invalidatePrefix("communities:");
  return Response.json(community, { status: 201 });
});
