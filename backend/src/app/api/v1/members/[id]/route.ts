import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { attachUsernames, resolveMemberId, toBaseUsername } from "@/lib/username";
import { memberIdentifierSchema } from "@/schemas/members";

const memberSelect =
  "id,full_name,avatar_url,headline,bio,member_type,alumni_category,branch,degree,admission_year,graduation_year,current_year,current_company,current_role,industry,city,country,skills,interests,linkedin_url,open_to_mentoring,open_to_referrals,open_to_chat,reputation_points";

export const GET = withAuth(async (request, { supabase, user, profile }) => {
  const identifier = memberIdentifierSchema.parse(decodeURIComponent(new URL(request.url).pathname.split("/").pop() ?? ""));
  const payload = await appCache.getOrSet(`member:${user.id}:${identifier.toLowerCase()}`, 25_000, async () => {
    await enforceRateLimit("search", `user:${user.id}`);
    const resolvedId = await resolveMemberId(supabase, user.id, identifier);

    // Allow a user whose profile_discoverable=false to still view their own /username profile
    if (!resolvedId) {
      const ownSlug = toBaseUsername(profile.full_name);
      if (identifier.toLowerCase() === ownSlug || identifier.toLowerCase() === user.id) {
        const [ownProfileRes, ownPrivacyRes] = await Promise.all([
          supabase.from("profiles").select("id,full_name,avatar_url,headline,bio,member_type,alumni_category,branch,degree,admission_year,graduation_year,current_year,current_company,current_role,industry,city,country,skills,interests,linkedin_url,reputation_points").eq("id", user.id).maybeSingle(),
          supabase.from("privacy_settings").select("open_to_mentoring,open_to_referrals,open_to_chat").eq("user_id", user.id).maybeSingle(),
        ]);
        if (ownProfileRes.error) throw new ApiError(500, "MEMBER_LOOKUP_FAILED", "Unable to load member profile");
        if (ownProfileRes.data) {
          return {
            ...ownProfileRes.data,
            open_to_mentoring: ownPrivacyRes.data?.open_to_mentoring ?? false,
            open_to_referrals: ownPrivacyRes.data?.open_to_referrals ?? false,
            open_to_chat: ownPrivacyRes.data?.open_to_chat ?? false,
            username: ownSlug || user.id,
          };
        }
      }
      throw new ApiError(404, "NOT_FOUND", "Member not found");
    }

    const { data, error } = await supabase
      .from("member_directory")
      .select(memberSelect)
      .eq("id", resolvedId)
      .maybeSingle();
    if (error) throw new ApiError(500, "MEMBER_LOOKUP_FAILED", "Unable to load member profile");
    if (!data) throw new ApiError(404, "NOT_FOUND", "Member not found");

    const [withUsername] = await attachUsernames(supabase, user.id, [data]);
    return withUsername;
  });

  return Response.json(payload);
});
