import { z } from "zod";

const nullableText = z.string().nullable();
const dateTime = z.string().datetime({ offset: true });

export const profileSchema = z.object({
  id: z.string().uuid(),
  username: z.string().optional(),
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
  username: z.string().optional(),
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
  reputation_points: z.number().int().optional(),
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
  is_archived: z.boolean().optional(),
  created_at: dateTime,
  is_member: z.boolean().optional(),
  member_count: z.number().int().optional(),
  unread_count: z.number().int().optional(),
  last_message_at: nullableText.optional(),
}).passthrough();
export type Community = z.infer<typeof communitySchema>;

export const chatMemberProfileSchema = z.object({
  id: z.string().uuid(),
  username: z.string(),
  full_name: nullableText,
  avatar_url: nullableText,
  headline: nullableText,
  member_type: z.enum(["student", "alumni"]).nullable(),
  branch: nullableText,
  graduation_year: z.number().int().nullable(),
  current_year: z.number().int().nullable().optional(),
  current_company: nullableText,
  current_role: nullableText,
  open_to_chat: z.boolean(),
  is_discoverable: z.boolean(),
}).passthrough();
export type ChatMemberProfile = z.infer<typeof chatMemberProfileSchema>;

export const communityMemberSchema = z.object({
  user_id: z.string().uuid(),
  role: z.string(),
  joined_at: dateTime,
  profile: chatMemberProfileSchema,
}).passthrough();
export type CommunityMember = z.infer<typeof communityMemberSchema>;

export const chatMessageSenderSchema = z.object({
  id: z.string().uuid(),
  username: z.string(),
  full_name: nullableText,
  avatar_url: nullableText,
  headline: nullableText,
  member_type: z.enum(["student", "alumni"]).nullable(),
}).passthrough();

export const chatReplyPreviewSchema = z.object({
  id: z.string().uuid(),
  sender_id: z.string().uuid(),
  sender_name: z.string(),
  body: z.string(),
  attachment_name: nullableText,
  deleted_at: nullableText,
}).passthrough();

export const chatMessageSchema = z.object({
  id: z.string().uuid(),
  community_id: z.string().uuid().optional(),
  conversation_id: z.string().uuid().optional(),
  sender_id: z.string().uuid(),
  recipient_id: z.string().uuid().optional(),
  reply_to_id: z.string().uuid().nullable(),
  body: z.string(),
  attachment_path: nullableText,
  attachment_name: nullableText,
  attachment_mime: nullableText,
  attachment_size: z.number().int().nullable(),
  attachment_url: nullableText.optional(),
  status: z.string(),
  edited_at: nullableText,
  deleted_at: nullableText,
  created_at: dateTime,
  updated_at: dateTime,
  sender: chatMessageSenderSchema,
  reply_to: chatReplyPreviewSchema.nullable(),
}).passthrough();
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const dmConversationSchema = z.object({
  id: z.string().uuid(),
  peer_id: z.string().uuid(),
  peer: chatMemberProfileSchema,
  my_last_read_at: dateTime,
  other_last_read_at: dateTime,
  last_message_at: dateTime,
  last_message_preview: z.string(),
  last_message_sender_id: z.string().uuid().nullable(),
  unread_count: z.number().int(),
  blocked_by_me: z.boolean(),
  blocked_me: z.boolean(),
  created_at: dateTime,
}).passthrough();
export type DmConversation = z.infer<typeof dmConversationSchema>;

export const chatAttachmentUploadSchema = z.object({
  attachment_path: z.string(),
  attachment_name: z.string(),
  attachment_mime: z.string(),
  attachment_size: z.number().int(),
  preview_url: nullableText,
}).passthrough();
export type ChatAttachmentUpload = z.infer<typeof chatAttachmentUploadSchema>;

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
  allow_direct_messages: z.boolean().optional(),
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

export const experienceSchema = z.object({
  id: z.string().uuid(),
  author_id: z.string().uuid().nullable(),
  author_name: nullableText.optional(),
  author_avatar: nullableText.optional(),
  category: z.enum(["placement", "interview"]),
  company: z.string(),
  role_title: z.string(),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  is_anonymous: z.boolean(),
  helpful_count: z.number().int(),
  my_helpful: z.boolean().optional(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export const startupSchema = z.object({
  id: z.string().uuid(),
  founder_id: z.string().uuid().nullable(),
  founder_name: nullableText,
  founder_avatar: nullableText,
  name: z.string(),
  tagline: z.string(),
  description: z.string(),
  industry: z.string(),
  stage: z.enum(["idea", "pre_seed", "seed", "series_a", "growth", "bootstrapped"]),
  location: nullableText,
  website: nullableText,
  looking_for: z.array(z.string()),
  is_listed: z.boolean(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export const eventSchema = z.object({
  id: z.string().uuid(),
  created_by: z.string().uuid().nullable(),
  title: z.string(),
  description: z.string(),
  starts_at: dateTime,
  ends_at: dateTime,
  timezone: z.string(),
  location: nullableText,
  meeting_url: nullableText,
  capacity: z.number().int().nullable(),
  status: z.enum(["published", "cancelled"]),
  my_rsvp: z.enum(["going", "interested", "cancelled"]).nullable().optional(),
  going_count: z.number().int().optional(),
  created_at: dateTime,
  updated_at: dateTime,
}).passthrough();

export const resumeReviewSchema = z.object({
  id: z.string().uuid(),
  requester_id: z.string().uuid().nullable(),
  reviewer_id: z.string().uuid().nullable(),
  requester_name: z.string().optional(),
  reviewer_name: nullableText.optional(),
  request_message: z.string(),
  status: z.enum(["requested", "claimed", "completed", "cancelled"]),
  feedback: nullableText,
  created_at: dateTime,
  updated_at: dateTime,
  completed_at: nullableText,
}).passthrough();

export const recognitionSchema = z.object({
  reputation_points: z.number().int(),
  badges: z.array(z.object({
    code: z.string(),
    title: z.string(),
    description: z.string(),
    points_required: z.number().int(),
    earned_at: dateTime,
  }).passthrough()),
}).passthrough();

export const leaderboardItemSchema = z.object({
  position: z.number().int(),
  user_id: z.string().uuid(),
  username: z.string().optional(),
  full_name: nullableText,
  avatar_url: nullableText,
  score: z.number().int(),
}).passthrough();

export const sharedContextSchema = z.object({
  same_branch: z.boolean(),
  same_batch: z.boolean(),
  shared_communities: z.array(z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
  }).passthrough()),
}).passthrough();
