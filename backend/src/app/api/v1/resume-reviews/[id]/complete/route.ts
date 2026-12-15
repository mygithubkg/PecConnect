import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { resumeReviewCompleteSchema } from "@/schemas/phase-two";

export const POST = withAuth(async (request, { user }) => {
  await enforceRateLimit("write", `resume-review-complete:${user.id}`);
  const id = new URL(request.url).pathname.split("/").at(-2);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Resume-review ID is invalid");
  const { feedback } = await parseJson(request, resumeReviewCompleteSchema);
  const result = await createAdminClient().rpc("complete_resume_review", {
    p_request_id: id,
    p_reviewer_id: user.id,
    p_feedback: feedback,
  });
  if (result.error?.message.includes("Claimed resume request not found")) {
    throw new ApiError(409, "REVIEW_NOT_CLAIMED", "This request is no longer assigned to you");
  }
  if (result.error) throw new ApiError(500, "REVIEW_COMPLETE_FAILED", "Unable to save the resume review");
  const completed = assertSupabase(result);
  return Response.json({ id: completed.id, status: completed.status });
});
