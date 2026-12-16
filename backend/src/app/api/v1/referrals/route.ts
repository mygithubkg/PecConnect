import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { referralCreateSchema, referralListQuerySchema } from "@/schemas/referral";
import { isNewAccount } from "@/services/content-filter";

const fields = "id,author_id,company,role_title,location,work_mode,job_type,description,eligibility,apply_method,external_url,deadline,slots_available,status,created_at,updated_at";

export const GET = withAuth(async (request, { supabase, user }) => {
  const filters = parseQuery(request, referralListQuerySchema);
  const queryKey = new URL(request.url).searchParams.toString();
  const payload = await appCache.getOrSet(`referrals:${user.id}:${queryKey}`, 20_000, async () => {
    await enforceRateLimit("search", `user:${user.id}`);
    let query = supabase.from("referral_posts")
      .select(fields)
      .in("status", ["open", "closed"])
      .order("created_at", { ascending: false })
      .limit(filters.limit + 1);
    if (filters.company) query = query.ilike("company", `%${filters.company}%`);
    if (filters.location) query = query.ilike("location", `%${filters.location}%`);
    if (filters.job_type) query = query.eq("job_type", filters.job_type);
    if (filters.cursor) query = query.lt("created_at", filters.cursor);
    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > filters.limit;
    const items = rows.slice(0, filters.limit);
    return { items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null };
  });
  return Response.json(payload);
}, { querySchema: referralListQuerySchema });

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  await enforceRateLimit(isNewAccount(profile.created_at) ? "write_new" : "write", `user:${user.id}`);
  const input = await parseJson(request, referralCreateSchema);
  const result = await supabase.from("referral_posts")
    .insert({ ...input, author_id: user.id })
    .select(fields)
    .single();
  if (result.error?.code === "42501") throw new ApiError(403, "ALUMNI_ONLY", "Only alumni can post referrals");
  const referral = assertSupabase(result);
  appCache.invalidatePrefix("referrals:");
  appCache.invalidatePrefix("home:");
  return Response.json(referral, { status: 201 });
});
