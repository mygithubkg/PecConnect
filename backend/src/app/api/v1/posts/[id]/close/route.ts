import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase";
import { z } from "zod";

export const POST = withAuth(async (request, { user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await createAdminClient().rpc("close_community_post", {
    p_actor_id: user.id,
    p_post_id: id,
  });
  if (result.error) {
    if (result.error.message.includes("Post not found")) throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
    throw new ApiError(409, "POST_CLOSE_FAILED", "Post cannot be closed in its current state");
  }
  return Response.json({ id, status: "closed" });
});
