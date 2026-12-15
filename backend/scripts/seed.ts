import { randomBytes } from "node:crypto";
import { createAdminClient } from "../src/lib/supabase";
import { getEnv } from "../src/lib/env";

const env = getEnv();
const hostname = new URL(env.SUPABASE_URL).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
  throw new Error("The sample seed script only runs against a local Supabase instance");
}

const admin = createAdminClient();
const communitiesToSeed = [
  { name: "PEC Connect", slug: "pec-connect", description: "General verified community for PEC students and alumni.", type: "general", visibility: "verified_members" },
  { name: "Career and Placements", slug: "career-placements", description: "Career questions, referrals, and placement preparation.", type: "placements", visibility: "verified_members" },
  { name: "PEC Founders", slug: "pec-founders", description: "A community for PEC founders and startup operators.", type: "startups", visibility: "verified_members" },
];

async function ensureUser(email: string, fullName: string) {
  const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listed.error) throw new Error("Unable to list local seed users");
  const existing = listed.data.users.find((user) => user.email === email);
  if (existing) return existing;

  const password = randomBytes(24).toString("base64url");
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (created.error) throw new Error("Unable to create local seed user");
  console.log(`Created local sample user ${email}; one-time password: ${password}`);
  return created.data.user;
}

const student = await ensureUser("student@pec-connect.test", "Sample PEC Student");
const alumni = await ensureUser("alumni@pec-connect.test", "Sample PEC Alumni");

const communityResult = await admin.from("communities")
  .upsert(communitiesToSeed, { onConflict: "slug" })
  .select("id,slug");
if (communityResult.error) throw new Error("Unable to seed communities");
const communityBySlug = new Map(communityResult.data.map((community) => [community.slug, community.id]));
const generalCommunityId = communityBySlug.get("pec-connect");
const careersCommunityId = communityBySlug.get("career-placements");
if (!generalCommunityId || !careersCommunityId) throw new Error("Seed community IDs are missing");

const profileResult = await admin.from("profiles").upsert([
  {
    id: student.id,
    full_name: "Sample PEC Student",
    member_type: "student",
    branch: "Computer Science",
    degree: "B.Tech",
    admission_year: 2022,
    current_year: 4,
    is_verified: true,
    verification_method: "admin",
    verified_at: new Date().toISOString(),
    onboarding_completed: true,
  },
  {
    id: alumni.id,
    full_name: "Sample PEC Alumni",
    member_type: "alumni",
    branch: "Computer Science",
    degree: "B.Tech",
    admission_year: 2014,
    graduation_year: 2018,
    roll_number: "SEED-ALUMNI-001",
    current_company: "Example Engineering",
    current_role: "Software Engineer",
    is_verified: true,
    verification_method: "admin",
    verified_at: new Date().toISOString(),
    onboarding_completed: true,
  },
]);
if (profileResult.error) throw new Error("Unable to seed sample profiles");

const privacyResult = await admin.from("privacy_settings").upsert([
  { user_id: student.id },
  { user_id: alumni.id, open_to_mentoring: true },
], { onConflict: "user_id" });
if (privacyResult.error) throw new Error("Unable to seed privacy settings");

const memberResult = await admin.from("community_members").upsert([
  { community_id: generalCommunityId, user_id: student.id },
  { community_id: generalCommunityId, user_id: alumni.id },
  { community_id: careersCommunityId, user_id: student.id },
  { community_id: careersCommunityId, user_id: alumni.id },
], { onConflict: "community_id,user_id" });
if (memberResult.error) throw new Error("Unable to seed community memberships");

const mentorResult = await admin.from("mentor_profiles").upsert({
  user_id: alumni.id,
  topics: ["career planning", "software engineering"],
  bio_for_mentoring: "Sample local mentor profile for development.",
  session_length_minutes: 30,
  timezone: "Asia/Kolkata",
  is_accepting_requests: true,
}, { onConflict: "user_id" });
if (mentorResult.error) throw new Error("Unable to seed mentor profile");

const startsAt = new Date();
startsAt.setUTCDate(startsAt.getUTCDate() + 2);
startsAt.setUTCHours(10, 0, 0, 0);
const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);
const slotResult = await admin.from("availability_slots").upsert({
  id: "20000000-0000-4000-8000-000000000001",
  mentor_id: alumni.id,
  starts_at: startsAt.toISOString(),
  ends_at: endsAt.toISOString(),
  is_booked: false,
});
if (slotResult.error) throw new Error("Unable to seed mentor availability");

const postResult = await admin.from("posts").upsert([
  {
    id: "10000000-0000-4000-8000-000000000001",
    community_id: generalCommunityId,
    author_id: student.id,
    title: "How do you plan a first software internship search?",
    body: "I am preparing for my first internship cycle and would appreciate advice on organizing applications and interview practice.",
    tags: ["internships", "career"],
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    community_id: careersCommunityId,
    author_id: alumni.id,
    title: "A simple approach to alumni mentoring",
    body: "Start with a focused question, share your context, and agree on a short follow-up plan after the conversation.",
    tags: ["mentoring", "career"],
  },
], { onConflict: "id" });
if (postResult.error) throw new Error("Unable to seed sample posts");

const referralResult = await admin.from("referral_posts").upsert({
  id: "30000000-0000-4000-8000-000000000001",
  author_id: alumni.id,
  company: "Example Engineering",
  role_title: "Software Engineering Intern",
  location: "Chandigarh",
  work_mode: "hybrid",
  job_type: "internship",
  description: "Sample local referral listing for API development and testing.",
  eligibility: { branches: ["Computer Science"], batches: [2026, 2027] },
  apply_method: "in_platform",
  status: "open",
}, { onConflict: "id" });
if (referralResult.error) throw new Error("Unable to seed sample referral");

console.log("Local PEC Connect sample data is ready");
