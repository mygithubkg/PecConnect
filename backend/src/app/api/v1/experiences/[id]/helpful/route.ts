import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";

function getId(request: Request) {
  const id = new URL(request.url).pathname.split("/").at(-2);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Experience ID is invalid");
  return id;
}

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `experience-helpful:${user.id}`);
  const experienceId = getId(request);
  const experience = await supabase.from("experience_feed").select("id,author_id").eq("id", experienceId).maybeSingle();
  if (experience.error) throw new ApiError(500, "EXPERIENCE_LOOKUP_FAILED", "Unable to load the experience");
  if (!experience.data) throw new ApiError(404, "EXPERIENCE_NOT_FOUND", "Experience not found");
  if (experience.data.author_id === user.id) throw new ApiError(400, "SELF_HELPFUL_MARK", "You cannot mark your own experience helpful");
  const result = await supabase.from("experience_helpful_marks")
    .insert({ user_id: user.id, experience_id: experienceId })
    .select("id,experience_id")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "ALREADY_MARKED", "You already marked this experience helpful");
  return Response.json(assertSupabase(result), { status: 201 });
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const result = await supabase.from("experience_helpful_marks")
    .delete()
    .eq("user_id", user.id)
    .eq("experience_id", getId(request))
    .select("experience_id");
  if (result.error) throw new ApiError(500, "HELPFUL_MARK_DELETE_FAILED", "Unable to remove the helpful mark");
  if (!result.data?.length) throw new ApiError(404, "HELPFUL_MARK_NOT_FOUND", "Helpful mark not found");
  return new Response(null, { status: 204 });
});
