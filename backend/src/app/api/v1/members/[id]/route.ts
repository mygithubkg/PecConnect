import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { memberIdSchema } from "@/schemas/members";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `user:${user.id}`);
  const id = memberIdSchema.parse(new URL(request.url).pathname.split("/").pop());
  const { data, error } = await supabase
    .from("member_directory")
    .select("id,full_name,avatar_url,headline,bio,member_type,alumni_category,branch,degree,admission_year,graduation_year,current_year,current_company,current_role,industry,city,country,skills,interests,linkedin_url,open_to_mentoring,open_to_referrals,open_to_chat,reputation_points")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new ApiError(500, "MEMBER_LOOKUP_FAILED", "Unable to load member profile");
  if (!data) throw new ApiError(404, "NOT_FOUND", "Member not found");
  return Response.json(data);
});
