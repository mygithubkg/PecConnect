import { z } from "zod";

const nullableText = z.string().nullable();
const dateTime = z.string().datetime({ offset: true });

export const profileSchema = z.object({
  id: z.string().uuid(),
  full_name: nullableText,
  avatar_url: nullableText,
  headline: nullableText,
  bio: nullableText,
  member_type: z.enum(["student", "alumni"]).nullable(),
  alumni_category: z.enum(["recent_alumni", "established_alumni", "entrepreneur"]).nullable(),
  branch: nullableText,
  degree: nullableText,
  admission_year: z.number().int().nullable(),
  graduation_year: z.number().int().nullable(),
  current_year: z.number().int().nullable(),
  current_company: nullableText,
  current_role: nullableText,
  industry: nullableText,
  city: nullableText,
  country: nullableText,
  skills: z.array(z.string()),
  interests: z.array(z.string()),
  linkedin_url: nullableText,
  is_verified: z.boolean(),
  verification_method: nullableText,
  verified_at: nullableText,
  role: z.enum(["member", "moderator", "admin"]),
  status: z.enum(["active", "suspended", "banned"]),
  onboarding_completed: z.boolean(),
  last_seen_at: nullableText,
  reputation_points: z.number().int(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export type Profile = z.infer<typeof profileSchema>;

export const consentSchema = z.object({
  document_type: z.enum(["terms", "privacy"]),
  version: z.string(),
  accepted_at: dateTime.optional(),
}).passthrough();

export const consentListSchema = z.object({ items: z.array(consentSchema) }).passthrough();

export const memberSchema = z.object({
  id: z.string().uuid(),
  full_name: nullableText,
  avatar_url: nullableText,
  headline: nullableText,
  bio: nullableText,
  member_type: z.enum(["student", "alumni"]).nullable(),
  alumni_category: z.enum(["recent_alumni", "established_alumni", "entrepreneur"]).nullable(),
  branch: nullableText,
  degree: nullableText,
  admission_year: z.number().int().nullable(),
  graduation_year: z.number().int().nullable(),
  current_year: z.number().int().nullable(),
  current_company: nullableText,
  current_role: nullableText,
  industry: nullableText,
  city: nullableText,
  country: nullableText,
  skills: z.array(z.string()),
  interests: z.array(z.string()),
  linkedin_url: nullableText,
  open_to_mentoring: z.boolean(),
  open_to_referrals: z.boolean(),
  open_to_chat: z.boolean(),
}).passthrough();

export type Member = z.infer<typeof memberSchema>;

export function pagedListSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable().optional(),
  }).passthrough();
}

export const communitySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  type: z.string(),
  visibility: z.enum(["verified_members", "private"]),
  created_by: z.string().uuid().nullable(),
  created_at: dateTime,
}).passthrough();

export const postSchema = z.object({
  id: z.string().uuid(),
  community_id: z.string().uuid(),
  author_id: z.string().uuid().nullable(),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  is_anonymous: z.boolean(),
  status: z.string(),
  accepted_answer_id: z.string().uuid().nullable(),
  view_count: z.number().int(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export const commentSchema = z.object({
  id: z.string().uuid(),
  post_id: z.string().uuid(),
  parent_id: z.string().uuid().nullable(),
  author_id: z.string().uuid().nullable(),
  body: z.string(),
  is_accepted: z.boolean(),
  helpful_count: z.number().int(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export const referralSchema = z.object({
  id: z.string().uuid(),
  author_id: z.string().uuid(),
  company: z.string(),
  role_title: z.string(),
  location: nullableText,
  work_mode: nullableText,
  job_type: z.enum(["full_time", "internship"]),
  description: z.string(),
  eligibility: z.unknown(),
  apply_method: z.enum(["in_platform", "external_link", "email"]),
  external_url: nullableText,
  deadline: nullableText,
  slots_available: z.number().int().nullable(),
  status: z.string(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export const notificationSchema = z.object({
  id: z.string().uuid(),
  type: z.string(),
  payload: z.record(z.string(), z.unknown()),
  read_at: nullableText,
  created_at: dateTime,
}).passthrough();

export const privacySettingsSchema = z.object({
  email_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  phone_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  linkedin_url_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  company_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  roll_number_visibility: z.literal("only_me"),
  city_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  profile_discoverable: z.boolean(),
  open_to_mentoring: z.boolean(),
  open_to_referrals: z.boolean(),
  open_to_chat: z.boolean(),
  max_active_mentees: z.number().int(),
  max_chat_requests_per_week: z.number().int(),
  email_notifications: z.boolean(),
  push_notifications: z.boolean(),
}).passthrough();

export const verificationRequestSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  degree: z.string(),
  branch: z.string(),
  admission_year: z.number().int(),
  graduation_year: z.number().int(),
  status: z.enum(["pending", "approved", "rejected"]),
  decision_reason: nullableText.optional(),
  created_at: dateTime,
  updated_at: dateTime.optional(),
}).passthrough();

export const availabilitySchema = z.object({
  id: z.string().uuid(),
  starts_at: dateTime,
  ends_at: dateTime,
}).passthrough();

export const mentorStatsSchema = z.object({
  user_id: z.string().uuid(),
  average_rating: z.number().nullable(),
  sessions_completed: z.number().int(),
  response_rate: z.number(),
  helpful_answers: z.number().int(),
}).passthrough();
