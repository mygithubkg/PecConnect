import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase";

export const POST = withAuth(async (request, { user }) => {
  await enforceRateLimit("write", `resume-review-claim:${user.id}`);
  const id = new URL(request.url).pathname.split("/").at(-2);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Resume-review ID is invalid");
  const result = await createAdminClient().rpc("claim_resume_review", { p_request_id: id, p_reviewer_id: user.id });
  if (result.error?.message.includes("no longer available")) throw new ApiError(409, "REVIEW_ALREADY_CLAIMED", "This request is no longer available");
  if (result.error?.message.includes("Verified active reviewer")) throw new ApiError(403, "REVIEWER_REQUIRED", "A verified active reviewer account is required");
  if (result.error) throw new ApiError(500, "REVIEW_CLAIM_FAILED", "Unable to claim this resume review");
  const claimed = assertSupabase(result);
  return Response.json({ id: claimed.id, status: claimed.status });
});
