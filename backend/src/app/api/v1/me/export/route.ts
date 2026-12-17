import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase";

export const GET = withAuth(async (_request, { user }) => {
  const admin = createAdminClient();
  const [
    profile,
    privacy,
    consents,
    verificationRequests,
    posts,
    comments,
    bookings,
    referralPosts,
    applications,
    reports,
    notifications,
    mentorProfile,
    slots,
    communityMemberships,
    communityMessages,
    dmConversations,
    dmMessages,
    userBlocks,
  ] = await Promise.all([
    admin.from("profiles").select("*").eq("id", user.id).single(),
    admin.from("privacy_settings").select("*").eq("user_id", user.id).maybeSingle(),
    admin.from("consents").select("*").eq("user_id", user.id),
    admin.from("verification_requests").select("*").eq("user_id", user.id),
    admin.from("posts").select("*").eq("author_id", user.id),
    admin.from("comments").select("*").eq("author_id", user.id),
    admin.from("bookings").select("*").or(`mentee_id.eq.${user.id},mentor_id.eq.${user.id}`),
    admin.from("referral_posts").select("*").eq("author_id", user.id),
    admin.from("referral_applications").select("*").eq("applicant_id", user.id),
    admin.from("reports").select("*").eq("reporter_id", user.id),
    admin.from("notifications").select("*").eq("user_id", user.id),
    admin.from("mentor_profiles").select("*").eq("user_id", user.id).maybeSingle(),
    admin.from("availability_slots").select("*").eq("mentor_id", user.id),
    admin.from("community_members").select("*").eq("user_id", user.id),
    admin.from("community_messages").select("*").eq("sender_id", user.id),
    admin.from("dm_conversations").select("*").or(`user_one_id.eq.${user.id},user_two_id.eq.${user.id}`),
    admin.from("dm_messages").select("*").or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`),
    admin.from("user_blocks").select("*").eq("blocker_id", user.id),
  ]);

  const data = {
    profile: assertSupabase(profile),
    privacy: assertSupabase(privacy),
    consents: assertSupabase(consents),
    verificationRequests: assertSupabase(verificationRequests),
    posts: assertSupabase(posts),
    comments: assertSupabase(comments),
    bookings: assertSupabase(bookings),
    referralPosts: assertSupabase(referralPosts),
    referralApplications: assertSupabase(applications),
    reports: assertSupabase(reports),
    notifications: assertSupabase(notifications),
    mentorProfile: assertSupabase(mentorProfile),
    availabilitySlots: assertSupabase(slots),
    communityMemberships: assertSupabase(communityMemberships),
    communityMessages: assertSupabase(communityMessages),
    dmConversations: assertSupabase(dmConversations),
    dmMessages: assertSupabase(dmMessages),
    userBlocks: assertSupabase(userBlocks),
  };
  if (!data.profile) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profile not found");
  return Response.json(data, {
    headers: {
      "Content-Disposition": `attachment; filename="pec-connect-export-${user.id}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
