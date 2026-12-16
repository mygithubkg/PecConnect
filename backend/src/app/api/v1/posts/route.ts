import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { postCreateSchema, postListQuerySchema } from "@/schemas/post";
import { countLinks, detectContentFlags, isNewAccount } from "@/services/content-filter";

const publicPostFields = "id,community_id,author_id,title,body,tags,is_anonymous,status,accepted_answer_id,view_count,created_at,updated_at";

export const GET = withAuth(async (request, { supabase, user }) => {
  const filters = parseQuery(request, postListQuerySchema);
  const queryKey = new URL(request.url).searchParams.toString();
  const payload = await appCache.getOrSet(`posts:${user.id}:${queryKey}`, 15_000, async () => {
    await enforceRateLimit("search", `user:${user.id}`);
    let query = supabase.from("community_posts")
      .select(publicPostFields)
      .limit(filters.limit + 1);
    if (filters.sort === "top") query = query.order("view_count", { ascending: false }).order("created_at", { ascending: false });
    else query = query.order("created_at", { ascending: false });
    if (filters.community_id) query = query.eq("community_id", filters.community_id);
    if (filters.q) query = query.textSearch("search_vector", filters.q, { type: "websearch" });
    if (filters.sort === "unanswered") query = query.is("accepted_answer_id", null).eq("status", "open");
    if (filters.cursor) query = query.lt("created_at", filters.cursor);
    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > filters.limit;
    const items = rows.slice(0, filters.limit);
    return { items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null };
  });
  return Response.json(payload);
}, { querySchema: postListQuerySchema });

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  const rateGroup = isNewAccount(profile.created_at) ? "write_new" : "write";
  await enforceRateLimit(rateGroup, `user:${user.id}`);
  await enforceRateLimit(rateGroup, `ip:${requestAddress(request)}`);
  const input = await parseJson(request, postCreateSchema);
  if (isNewAccount(profile.created_at) && countLinks(`${input.title} ${input.body}`) > 1) {
    throw new ApiError(400, "LINK_LIMIT_EXCEEDED", "New accounts may include at most one link in a post");
  }
  const result = await supabase.from("posts")
    .insert({ ...input, author_id: user.id })
    .select("id,community_id,title,body,tags,is_anonymous,status,created_at")
    .single();
  if (result.error?.code === "23514" && result.error.message.includes("Duplicate post content")) {
    throw new ApiError(409, "DUPLICATE_CONTENT", "A very similar post was created recently");
  }
  const post = assertSupabase(result);
  if (!post) throw new ApiError(500, "POST_CREATE_FAILED", "Unable to create the post");
  const flags = detectContentFlags(`${input.title}\n${input.body}`);
  if (flags.length) {
    const flagResult = await createAdminClient().from("content_flags").insert(
      flags.map((reason) => ({ content_type: "post", content_id: post.id, author_id: user.id, reason })),
    );
    assertSupabase(flagResult);
  }
  appCache.invalidatePrefix("posts:");
  appCache.invalidatePrefix("home:");
  return Response.json(post, { status: 201 });
});
