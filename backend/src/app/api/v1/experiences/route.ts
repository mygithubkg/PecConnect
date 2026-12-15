import { randomUUID } from "node:crypto";
import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { experienceCreateSchema, experienceListQuerySchema } from "@/schemas/phase-two";

const feedFields = "id,author_id,author_name,author_avatar,category,company,role_title,title,body,tags,is_anonymous,helpful_count,created_at,updated_at";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `experiences:${user.id}`);
  const filters = parseQuery(request, experienceListQuerySchema);
  let query = supabase.from("experience_feed")
    .select(feedFields)
    .limit(filters.limit + 1);
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.company) query = query.ilike("company", `%${filters.company}%`);
  if (filters.q) query = query.textSearch("search_vector", filters.q, { type: "websearch" });
  if (filters.sort === "helpful") query = query.order("helpful_count", { ascending: false });
  query = query.order("created_at", { ascending: false });
  if (filters.cursor) query = query.lt("created_at", filters.cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > filters.limit;
  const pageItems = rows.slice(0, filters.limit);
  const experienceIds = pageItems.map((item) => item.id);
  const marksResult = experienceIds.length
    ? await supabase.from("experience_helpful_marks").select("experience_id").eq("user_id", user.id).in("experience_id", experienceIds)
    : { data: [], error: null };
  if (marksResult.error) throw new ApiError(500, "HELPFUL_MARK_LOOKUP_FAILED", "Unable to load experience feedback state");
  const markedIds = new Set((marksResult.data ?? []).map((mark) => mark.experience_id));
  const items = pageItems.map((item) => ({ ...item, my_helpful: markedIds.has(item.id) }));
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null });
}, { querySchema: experienceListQuerySchema });

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `experiences:${user.id}`);
  const input = await parseJson(request, experienceCreateSchema);
  const id = randomUUID();
  const result = await supabase.from("experiences")
    .insert({ ...input, id, author_id: user.id });
  if (result.error?.code === "23514") throw new ApiError(400, "EXPERIENCE_INVALID", "Experience content is not valid");
  assertSupabase(result);
  const created = await supabase.from("experience_feed").select(feedFields).eq("id", id).single();
  if (created.error) throw new ApiError(500, "EXPERIENCE_LOOKUP_FAILED", "Experience was created but could not be loaded");
  return Response.json({ ...created.data, my_helpful: false }, { status: 201 });
});
