import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase";
import { z } from "zod";

export const POST = withAuth(async (request, { user }) => {
  const applicationId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const admin = createAdminClient();
  const result = await admin.from("referral_applications")
    .update({ status: "withdrawn" })
    .eq("id", applicationId)
    .eq("applicant_id", user.id)
    .in("status", ["submitted", "shortlisted"])
    .select("id,status,updated_at")
    .maybeSingle();
  const application = assertSupabase(result);
  if (!application) throw new ApiError(404, "APPLICATION_NOT_FOUND", "Application not found");
  return Response.json(application);
});
