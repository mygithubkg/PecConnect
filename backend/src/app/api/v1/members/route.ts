import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { attachUsernames } from "@/lib/username";
import { memberListQuerySchema } from "@/schemas/members";

export const GET = withAuth(async (request, { supabase, user }) => {
  const filters = parseQuery(request, memberListQuerySchema);
  const queryKey = new URL(request.url).searchParams.toString();
  const payload = await appCache.getOrSet(`members:${user.id}:${queryKey}`, 20_000, async () => {
    await enforceRateLimit("search", `user:${user.id}`);
    let query = supabase.from("member_directory")
      .select("id,full_name,avatar_url,headline,bio,member_type,alumni_category,branch,degree,admission_year,graduation_year,current_year,current_company,current_role,industry,city,country,skills,interests,linkedin_url,open_to_mentoring,open_to_referrals,open_to_chat")
      .order("id", { ascending: true })
      .limit(filters.limit + 1);
    if (filters.q) query = query.textSearch("search_vector", filters.q, { type: "websearch" });
    if (filters.member_type) query = query.eq("member_type", filters.member_type);
    if (filters.alumni_category) query = query.eq("alumni_category", filters.alumni_category);
    if (filters.branch) query = query.ilike("branch", `%${filters.branch}%`);
    if (filters.graduation_year) query = query.eq("graduation_year", filters.graduation_year);
    if (filters.company) query = query.ilike("current_company", `%${filters.company}%`);
    if (filters.industry) query = query.ilike("industry", `%${filters.industry}%`);
    if (filters.skill) query = query.contains("skills", [filters.skill]);
    if (filters.open_to_mentoring !== undefined) query = query.eq("open_to_mentoring", filters.open_to_mentoring);
    if (filters.open_to_referrals !== undefined) query = query.eq("open_to_referrals", filters.open_to_referrals);
    if (filters.open_to_chat !== undefined) query = query.eq("open_to_chat", filters.open_to_chat);
    if (filters.open_to_mentoring === true || filters.exclude_self === true) {
      query = query.neq("id", user.id);
    }
    if (filters.cursor) query = query.gt("id", filters.cursor);

    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > filters.limit;
    const rawItems = rows.slice(0, filters.limit);
    const items = await attachUsernames(supabase, user.id, rawItems);
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  });

  return Response.json(payload);
}, { querySchema: memberListQuerySchema });
