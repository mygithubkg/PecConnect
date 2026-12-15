import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { postUpdateSchema } from "@/schemas/post";
import { z } from "zod";

export const GET = withAuth(async (request, { supabase }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const result = await supabase.from("community_posts")
    .select("id,community_id,author_id,title,body,tags,is_anonymous,status,accepted_answer_id,view_count,created_at,updated_at")
    .eq("id", id)
    .maybeSingle();
  const post = assertSupabase(result);
  if (!post) throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  return Response.json(post);
});

export const PATCH = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const input = await parseJson(request, postUpdateSchema);
  const result = await supabase.from("posts")
    .update(input)
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id,title,body,tags,is_anonymous,updated_at")
    .maybeSingle();
  const post = assertSupabase(result);
  if (!post) throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  return Response.json(post);
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const result = await supabase.from("posts")
    .delete()
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id");
  const deleted = assertSupabase(result);
  if (!deleted?.length) throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  return new Response(null, { status: 204 });
});
