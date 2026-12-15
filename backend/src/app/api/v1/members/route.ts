import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { memberListQuerySchema } from "@/schemas/members";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `user:${user.id}`);
  const filters = parseQuery(request, memberListQuerySchema);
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
  if (filters.cursor) query = query.gt("id", filters.cursor);

  const rows = assertSupabase(await query);
  const hasMore = (rows?.length ?? 0) > filters.limit;
  const items = (rows ?? []).slice(0, filters.limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null });
}, { querySchema: memberListQuerySchema });
