import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { referralApplicationSchema } from "@/schemas/referral";
import { countLinks, isNewAccount } from "@/services/content-filter";
import { z } from "zod";

export const GET = withAuth(async (request, { supabase }) => {
  const postId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const result = await supabase.from("referral_applications")
    .select("id,post_id,applicant_id,note,resume_url,status,created_at,updated_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: false });
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  const rateGroup = isNewAccount(profile.created_at) ? "write_new" : "write";
  await enforceRateLimit(rateGroup, `application:user:${user.id}`);
  await enforceRateLimit(rateGroup, `application:ip:${requestAddress(request)}`);
  const postId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const input = await parseJson(request, referralApplicationSchema);
  if (isNewAccount(profile.created_at) && countLinks(input.note) > 1) {
    throw new ApiError(400, "LINK_LIMIT_EXCEEDED", "New accounts may include at most one link in an application note");
  }
  if (input.resume_path && !input.resume_path.startsWith(`${user.id}/`)) {
    throw new ApiError(400, "INVALID_RESUME_PATH", "Resume must be uploaded to your own private folder");
  }
  const result = await supabase.from("referral_applications")
    .insert({ post_id: postId, applicant_id: user.id, note: input.note, resume_url: input.resume_path ?? null })
    .select("id,post_id,note,status,created_at")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "ALREADY_APPLIED", "You have already applied to this referral");
  if (result.error?.code === "23514" && result.error.message.includes("Daily referral")) {
    throw new ApiError(429, "DAILY_APPLICATION_LIMIT", "The daily application limit has been reached");
  }
  if (result.error?.code === "23514" && result.error.message.includes("own referral")) {
    throw new ApiError(400, "OWN_REFERRAL", "You cannot apply to your own referral");
  }
  return Response.json(assertSupabase(result), { status: 201 });
});
