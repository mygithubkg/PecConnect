import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { introductionFeedQuerySchema } from "@/schemas/introduction";

export const GET = withAuth(async (request, { supabase, user }) => {
  const { limit, cursor } = parseQuery(request, introductionFeedQuerySchema);
  await enforceRateLimit("search", `introductions:${user.id}`);
  let query = supabase.from("member_directory")
    .select("id,full_name,avatar_url,headline,bio,member_type,branch,graduation_year,current_company,city,created_at")
    .not("bio", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (cursor) query = query.lt("created_at", cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null });
}, { querySchema: introductionFeedQuerySchema });
