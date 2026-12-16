import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { attachUsernames } from "@/lib/username";

const publicPostFields = "id,community_id,author_id,title,body,tags,is_anonymous,status,accepted_answer_id,view_count,created_at,updated_at";
const referralFields = "id,author_id,company,role_title,location,work_mode,job_type,description,eligibility,apply_method,external_url,deadline,slots_available,status,created_at,updated_at";
const eventFields = "id,created_by,title,description,starts_at,ends_at,timezone,location,meeting_url,capacity,status,created_at,updated_at";
const mentorFields = "id,full_name,avatar_url,headline,bio,member_type,alumni_category,branch,degree,admission_year,graduation_year,current_year,current_company,current_role,industry,city,country,skills,interests,linkedin_url,open_to_mentoring,open_to_referrals,open_to_chat";

/**
 * Aggregated Home workspace feed returning introductions, recent posts, available mentors
 * (excluding the current user), referrals, and upcoming events in a single cached call.
 */
export const GET = withAuth(async (_request, { supabase, user }) => {
  const payload = await appCache.getOrSet(`home:${user.id}`, 20_000, async () => {
    await enforceRateLimit("search", `home:${user.id}`);
    const nowIso = new Date().toISOString();

    const [introRes, postRes, mentorRes, referralRes, eventRes] = await Promise.all([
      supabase.from("member_directory")
        .select("id,full_name,avatar_url,headline,bio,member_type,branch,degree,graduation_year,current_year,current_company,current_role,industry,city,open_to_mentoring,open_to_referrals,created_at")
        .not("bio", "is", null)
        .order("created_at", { ascending: false })
        .limit(9),
      supabase.from("community_posts")
        .select(publicPostFields)
        .order("created_at", { ascending: false })
        .limit(4),
      supabase.from("member_directory")
        .select(mentorFields)
        .eq("open_to_mentoring", true)
        .neq("id", user.id)
        .order("id", { ascending: true })
        .limit(3),
      supabase.from("referral_posts")
        .select(referralFields)
        .in("status", ["open", "closed"])
        .order("created_at", { ascending: false })
        .limit(3),
      supabase.from("event_directory")
        .select(eventFields)
        .eq("status", "published")
        .gte("ends_at", nowIso)
        .order("starts_at", { ascending: true })
        .limit(3),
    ]);

    const rawIntros = assertSupabase(introRes) ?? [];
    const hasMoreIntros = rawIntros.length > 8;
    const introSlice = rawIntros.slice(0, 8);
    const posts = assertSupabase(postRes) ?? [];
    const rawMentors = assertSupabase(mentorRes) ?? [];
    const referrals = assertSupabase(referralRes) ?? [];
    const rawEvents = assertSupabase(eventRes) ?? [];

    let events = rawEvents.map((event) => ({ ...event, my_rsvp: null as string | null, going_count: 0 }));
    if (rawEvents.length) {
      const eventIds = rawEvents.map((event) => event.id);
      const [rsvpRes, countRes] = await Promise.all([
        supabase.from("event_rsvps").select("event_id,status").eq("user_id", user.id).in("event_id", eventIds),
        supabase.rpc("get_event_rsvp_counts", { p_event_ids: eventIds }),
      ]);
      const rsvps = assertSupabase(rsvpRes) ?? [];
      const counts = assertSupabase(countRes) ?? [];
      const ownStatus = new Map<string, string>(rsvps.map((rsvp: { event_id: string; status: string }) => [rsvp.event_id, rsvp.status]));
      const goingCount = new Map<string, number>(counts.map((row: { event_id: string; going_count: number }) => [row.event_id, row.going_count]));
      events = rawEvents.map((event) => ({
        ...event,
        my_rsvp: ownStatus.get(event.id) ?? null,
        going_count: goingCount.get(event.id) ?? 0,
      }));
    }

    const [introductionsWithUsernames, mentorsWithUsernames] = await Promise.all([
      attachUsernames(supabase, user.id, introSlice),
      attachUsernames(supabase, user.id, rawMentors),
    ]);

    return {
      introductions: {
        items: introductionsWithUsernames,
        nextCursor: hasMoreIntros ? introductionsWithUsernames[introductionsWithUsernames.length - 1]?.created_at ?? null : null,
      },
      posts: { items: posts, nextCursor: null },
      mentors: { items: mentorsWithUsernames, nextCursor: null },
      referrals: { items: referrals, nextCursor: null },
      events: { items: events, nextCursor: null },
    };
  });

  return Response.json(payload);
});
