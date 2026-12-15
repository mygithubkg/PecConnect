import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { applicationDecisionSchema } from "@/schemas/referral";
import { z } from "zod";

export const PATCH = withAuth(async (request, { user }) => {
  const parts = new URL(request.url).pathname.split("/");
  const postId = z.string().uuid().parse(parts.at(-3));
  const applicationId = z.string().uuid().parse(parts.at(-1));
  const input = await parseJson(request, applicationDecisionSchema);
  const admin = createAdminClient();
  const application = assertSupabase(await admin.from("referral_applications")
    .select("id,post_id")
    .eq("id", applicationId)
    .eq("post_id", postId)
    .maybeSingle());
  if (!application) throw new ApiError(404, "APPLICATION_NOT_FOUND", "Application not found");
  const referral = assertSupabase(await admin.from("referral_posts")
    .select("author_id")
    .eq("id", postId)
    .maybeSingle());
  if (!referral || referral.author_id !== user.id) throw new ApiError(404, "APPLICATION_NOT_FOUND", "Application not found");

  const result = await admin.from("referral_applications")
    .update({ status: input.status })
    .eq("id", applicationId)
    .eq("post_id", postId)
    .select("id,post_id,applicant_id,status,updated_at")
    .single();
  return Response.json(assertSupabase(result));
});
