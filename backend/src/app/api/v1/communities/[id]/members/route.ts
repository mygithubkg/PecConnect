import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { communityIdSchema, communityMembersQuerySchema } from "@/schemas/community";

export const GET = withAuth(async (request, { supabase }) => {
  const communityId = communityIdSchema.parse(new URL(request.url).pathname.split("/").at(-2));
  const { limit, cursor } = parseQuery(request, communityMembersQuerySchema);
  let query = supabase.from("community_members")
    .select("user_id,role,joined_at")
    .eq("community_id", communityId)
    .order("user_id")
    .limit(limit + 1);
  if (cursor) query = query.gt("user_id", cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.user_id ?? null : null });
}, { querySchema: communityMembersQuerySchema });
