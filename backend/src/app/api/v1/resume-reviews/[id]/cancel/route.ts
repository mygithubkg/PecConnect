import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase";

export const POST = withAuth(async (request, { user }) => {
  await enforceRateLimit("write", `resume-review-cancel:${user.id}`);
  const id = new URL(request.url).pathname.split("/").at(-2);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Resume-review ID is invalid");
  const result = await createAdminClient().rpc("cancel_resume_review", { p_request_id: id, p_requester_id: user.id });
  if (result.error?.message.includes("cannot be cancelled")) throw new ApiError(409, "REVIEW_CANNOT_CANCEL", "Only unclaimed requests can be cancelled");
  if (result.error) throw new ApiError(500, "REVIEW_CANCEL_FAILED", "Unable to cancel the resume-review request");
  const cancelled = assertSupabase(result);
  return Response.json({ id: cancelled.id, status: cancelled.status });
});
