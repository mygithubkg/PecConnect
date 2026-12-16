import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { attachUsernames } from "@/lib/username";
import { introductionFeedQuerySchema } from "@/schemas/introduction";

export const GET = withAuth(async (request, { supabase, user }) => {
  const { limit, cursor } = parseQuery(request, introductionFeedQuerySchema);
  const payload = await appCache.getOrSet(`introductions:${user.id}:${limit}:${cursor ?? ""}`, 20_000, async () => {
    await enforceRateLimit("search", `introductions:${user.id}`);
    let query = supabase.from("member_directory")
      .select("id,full_name,avatar_url,headline,bio,member_type,branch,degree,graduation_year,current_year,current_company,current_role,industry,city,open_to_mentoring,open_to_referrals,created_at")
      .not("bio", "is", null)
      .order("created_at", { ascending: false })
      .limit(limit + 1);
    if (cursor) query = query.lt("created_at", cursor);
    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > limit;
    const items = await attachUsernames(supabase, user.id, rows.slice(0, limit));
    return { items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null };
  });
  return Response.json(payload);
}, { querySchema: introductionFeedQuerySchema });
