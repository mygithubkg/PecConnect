import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `resume-url:${user.id}`);
  const id = new URL(request.url).pathname.split("/").at(-2);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Resume-review ID is invalid");
  const result = await supabase.from("resume_review_directory")
    .select("requester_id,reviewer_id")
    .eq("id", id)
    .maybeSingle();
  if (result.error) throw new ApiError(500, "RESUME_REVIEW_LOOKUP_FAILED", "Unable to load the resume-review request");
  if (!result.data) throw new ApiError(404, "RESUME_REVIEW_NOT_FOUND", "Resume-review request not found");
  if (result.data.requester_id !== user.id && result.data.reviewer_id !== user.id) {
    throw new ApiError(403, "RESUME_ACCESS_DENIED", "Only the requester and assigned reviewer can view this resume");
  }
  const requestDetails = await createAdminClient().from("resume_review_requests")
    .select("resume_path").eq("id", id).maybeSingle();
  if (requestDetails.error) throw new ApiError(500, "RESUME_REVIEW_LOOKUP_FAILED", "Unable to load the resume file");
  if (!requestDetails.data) throw new ApiError(404, "RESUME_REVIEW_NOT_FOUND", "Resume-review request not found");
  const signed = await createAdminClient().storage.from("resume-reviews")
    .createSignedUrl(requestDetails.data.resume_path, 5 * 60, { download: true });
  if (signed.error) throw new ApiError(500, "RESUME_LINK_FAILED", "Unable to create a secure resume link");
  return Response.json({ url: signed.data.signedUrl, expires_in: 300 });
});
