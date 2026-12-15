import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { assertSupabase } from "@/lib/errors";
import { z } from "zod";

export const POST = withAuth(async (request, { supabase, user }) => {
  const commentId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await supabase.from("helpful_marks")
    .insert({ user_id: user.id, comment_id: commentId })
    .select("comment_id")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "ALREADY_MARKED", "You have already marked this answer helpful");
  if (result.error?.code === "23503") throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found");
  return Response.json(assertSupabase(result), { status: 201 });
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const commentId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await supabase.from("helpful_marks")
    .delete()
    .eq("user_id", user.id)
    .eq("comment_id", commentId);
  if (result.error) throw new ApiError(500, "HELPFUL_MARK_DELETE_FAILED", "Unable to remove the helpful mark");
  return new Response(null, { status: 204 });
});
