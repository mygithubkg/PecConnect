import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { commentCreateSchema } from "@/schemas/post";
import { countLinks, detectContentFlags, isNewAccount } from "@/services/content-filter";
import { z } from "zod";

export const GET = withAuth(async (request, { supabase }) => {
  const postId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await supabase.from("comments")
    .select("id,post_id,parent_id,author_id,body,is_accepted,helpful_count,created_at,updated_at")
    .eq("post_id", postId)
    .eq("status", "visible")
    .order("created_at");
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  const rateGroup = isNewAccount(profile.created_at) ? "write_new" : "write";
  await enforceRateLimit(rateGroup, `user:${user.id}`);
  await enforceRateLimit(rateGroup, `ip:${requestAddress(request)}`);
  const postId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const input = await parseJson(request, commentCreateSchema);
  if (isNewAccount(profile.created_at) && countLinks(input.body) > 1) {
    throw new ApiError(400, "LINK_LIMIT_EXCEEDED", "New accounts may include at most one link in a comment");
  }
  const result = await supabase.from("comments")
    .insert({ ...input, post_id: postId, author_id: user.id })
    .select("id,post_id,parent_id,author_id,body,is_accepted,helpful_count,created_at")
    .single();
  if (result.error?.code === "23503") throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  const comment = assertSupabase(result);
  if (!comment) throw new ApiError(500, "COMMENT_CREATE_FAILED", "Unable to create the comment");
  const flags = detectContentFlags(input.body);
  if (flags.length) {
    const flagResult = await createAdminClient().from("content_flags").insert(
      flags.map((reason) => ({ content_type: "comment", content_id: comment.id, author_id: user.id, reason })),
    );
    assertSupabase(flagResult);
  }
  return Response.json(comment, { status: 201 });
});
