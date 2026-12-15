import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { z } from "zod";

const updateSchema = z.object({ body: z.string().trim().min(1).max(10000) }).strict();

export const PATCH = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const input = await parseJson(request, updateSchema);
  const result = await supabase.from("comments")
    .update(input)
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id,body,updated_at")
    .maybeSingle();
  const comment = assertSupabase(result);
  if (!comment) throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found");
  return Response.json(comment);
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const result = await supabase.from("comments")
    .delete()
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id");
  const deleted = assertSupabase(result);
  if (!deleted?.length) throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found");
  return new Response(null, { status: 204 });
});
