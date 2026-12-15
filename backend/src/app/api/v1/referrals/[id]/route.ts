import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { referralUpdateSchema } from "@/schemas/referral";
import { z } from "zod";

export const PATCH = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const input = await parseJson(request, referralUpdateSchema);
  const existingResult = await supabase.from("referral_posts")
    .select("company,role_title,location,work_mode,job_type,description,eligibility,apply_method,external_url,deadline,slots_available")
    .eq("id", id)
    .eq("author_id", user.id)
    .maybeSingle();
  const existing = assertSupabase(existingResult);
  if (!existing) throw new ApiError(404, "REFERRAL_NOT_FOUND", "Referral not found");
  const merged = referralUpdateSchema.safeParse({ ...existing, ...input });
  if (!merged.success) throw new ApiError(400, "VALIDATION_ERROR", "Referral fields are not valid together", merged.error.flatten());
  const result = await supabase.from("referral_posts")
    .update(input)
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id,company,role_title,location,work_mode,job_type,description,eligibility,apply_method,external_url,deadline,slots_available,status,updated_at")
    .maybeSingle();
  if (result.error) {
    throw new ApiError(500, "REFERRAL_UPDATE_FAILED", "Unable to update the referral");
  }
  const referral = assertSupabase(result);
  if (!referral) throw new ApiError(404, "REFERRAL_NOT_FOUND", "Referral not found");
  return Response.json(referral);
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const result = await supabase.from("referral_posts")
    .delete()
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id");
  const deleted = assertSupabase(result);
  if (!deleted?.length) throw new ApiError(404, "REFERRAL_NOT_FOUND", "Referral not found");
  return new Response(null, { status: 204 });
});
