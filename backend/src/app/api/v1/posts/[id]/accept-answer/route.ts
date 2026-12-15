import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { acceptAnswerSchema } from "@/schemas/post";
import { z } from "zod";

export const POST = withAuth(async (request, { user }) => {
  const postId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const { comment_id } = await parseJson(request, acceptAnswerSchema);
  const result = await createAdminClient().rpc("accept_post_answer", {
    p_actor_id: user.id,
    p_post_id: postId,
    p_comment_id: comment_id,
  });
  if (result.error) {
    if (result.error.message.includes("not found")) throw new ApiError(404, "POST_OR_COMMENT_NOT_FOUND", "Post or answer not found");
    throw new ApiError(409, "ANSWER_ACCEPT_FAILED", "This answer cannot be accepted");
  }
  return Response.json({ post_id: postId, accepted_answer_id: comment_id });
});
