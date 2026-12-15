import { withRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase";

export const GET = withRole(["admin"], async () => {
  const admin = createAdminClient();
  const [profiles, activeProfiles, posts, bookings, referrals, reports] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("is_verified", true),
    admin.from("profiles").select("id", { count: "exact", head: true }).gte("last_seen_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
    admin.from("posts").select("id", { count: "exact", head: true }),
    admin.from("bookings").select("id", { count: "exact", head: true }),
    admin.from("referral_posts").select("id", { count: "exact", head: true }),
    admin.from("reports").select("id", { count: "exact", head: true }).in("status", ["open", "reviewing"]),
  ]);
  const results = [profiles, activeProfiles, posts, bookings, referrals, reports];
  if (results.some((result) => result.error)) {
    return Response.json({ error: { code: "STATS_UNAVAILABLE", message: "Unable to load platform statistics" } }, { status: 500 });
  }
  return Response.json({
    verified_users: profiles.count ?? 0,
    daily_active_users: activeProfiles.count ?? 0,
    posts: posts.count ?? 0,
    bookings: bookings.count ?? 0,
    referrals: referrals.count ?? 0,
    open_reports: reports.count ?? 0,
  });
});
