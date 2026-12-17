import { z } from "zod";
import {
  availabilitySchema,
  chatAttachmentUploadSchema,
  chatMemberProfileSchema,
  chatMessageSchema,
  commentSchema,
  communityMemberSchema,
  communitySchema,
  dmConversationSchema,
  eventSchema,
  experienceSchema,
  leaderboardItemSchema,
  mentorStatsSchema,
  memberSchema,
  notificationSchema,
  pagedListSchema,
  postSchema,
  referralSchema,
  recognitionSchema,
  resumeReviewSchema,
  sharedContextSchema,
  startupSchema,
} from "@/lib/api/models";
import { apiClient, apiFetch, apiRequest } from "@/lib/api/client";

const emptyResponseSchema = z.undefined();
const bareList = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) }).passthrough();
const introductionItemSchema = z.object({
  id: z.string().uuid(),
  username: z.string().optional(),
  full_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  headline: z.string().nullable(),
  bio: z.string().nullable(),
  member_type: z.enum(["student", "alumni"]).nullable(),
  branch: z.string().nullable(),
  degree: z.string().nullable().optional(),
  graduation_year: z.number().int().nullable(),
  current_year: z.number().int().nullable().optional(),
  current_company: z.string().nullable(),
  current_role: z.string().nullable().optional(),
  industry: z.string().nullable().optional(),
  city: z.string().nullable(),
  open_to_mentoring: z.boolean().optional(),
  open_to_referrals: z.boolean().optional(),
  created_at: z.string().datetime({ offset: true }),
}).passthrough();
const introductionsListSchema = pagedListSchema(introductionItemSchema);

export async function listMembers(query: {
  q?: string;
  member_type?: "student" | "alumni";
  alumni_category?: "recent_alumni" | "established_alumni" | "entrepreneur";
  branch?: string;
  graduation_year?: number;
  company?: string;
  industry?: string;
  skill?: string;
  open_to_mentoring?: "true" | "false";
  open_to_referrals?: "true" | "false";
  open_to_chat?: "true" | "false";
  exclude_self?: "true" | "false";
  limit?: number;
  cursor?: string;
} = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined) params.set(key, String(value));
  });
  const search = params.toString();
  return apiFetch(
    async () => ({ response: await apiRequest(`/api/v1/members${search ? `?${search}` : ""}`, { method: "GET" }) }),
    pagedListSchema(memberSchema),
  );
}

export async function getMember(idOrUsername: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/members/{id}", { params: { path: { id: idOrUsername } } }),
    memberSchema,
  );
}

export async function getMemberSharedContext(id: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/members/{id}/shared-context", { params: { path: { id } } }),
    sharedContextSchema,
  );
}

export async function getMemberRecognition(id: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/members/{id}/recognition", { params: { path: { id } } }),
    recognitionSchema,
  );
}

export async function listLeaderboard(query: { period?: "all_time" | "this_month"; limit?: number } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/leaderboard", { params: { query } }),
    bareList(leaderboardItemSchema),
  );
}

export async function listIntroductions(query: { limit?: number; cursor?: string } = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/introductions", { params: { query } }), introductionsListSchema);
}

export async function listCommunities(query?: { include_archived?: "true" | "false" }) {
  const cleanQuery = query?.include_archived === "true" || query?.include_archived === "false"
    ? { include_archived: query.include_archived }
    : undefined;
  return apiFetch(
    () => apiClient.GET("/api/v1/communities", cleanQuery ? { params: { query: cleanQuery } } : {}),
    bareList(communitySchema).extend({ schema_ready: z.boolean().optional() }),
  );
}

export async function createCommunity(input: {
  name: string;
  slug: string;
  description: string;
  type: "general" | "branch" | "batch" | "placements" | "startups" | "custom";
  visibility: "verified_members" | "private";
}) {
  return apiFetch(() => apiClient.POST("/api/v1/communities", { body: input }), communitySchema);
}

export async function updateCommunity(id: string, input: {
  name?: string;
  slug?: string;
  description?: string;
  type?: "general" | "branch" | "batch" | "placements" | "startups" | "custom";
  visibility?: "verified_members" | "private";
  is_archived?: boolean;
}) {
  return apiFetch(
    () => apiClient.PATCH("/api/v1/communities/{id}", { params: { path: { id } }, body: input }),
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      slug: z.string(),
      description: z.string(),
      type: z.string(),
      visibility: z.string(),
      is_archived: z.boolean(),
      updated_at: z.string().datetime({ offset: true }),
    }).passthrough(),
  );
}

export async function joinCommunity(id: string) {
  const membershipSchema = z.object({ community_id: z.string().uuid(), user_id: z.string().uuid(), role: z.string() }).passthrough();
  return apiFetch(() => apiClient.POST("/api/v1/communities/{id}/membership", { params: { path: { id } } }), membershipSchema);
}

export async function leaveCommunity(id: string) {
  return apiFetch(() => apiClient.DELETE("/api/v1/communities/{id}/membership", { params: { path: { id } } }), emptyResponseSchema);
}

export async function listCommunityMembers(id: string, query: { q?: string; limit?: number; cursor?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/communities/{id}/members", { params: { path: { id }, query } }),
    pagedListSchema(communityMemberSchema),
  );
}

export type ChatMessageInput = {
  body: string;
  reply_to_id?: string;
  attachment_path?: string;
  attachment_name?: string;
  attachment_mime?: "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "application/pdf" | "text/plain" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  attachment_size?: number;
};

export async function listCommunityMessages(communityId: string, query: { limit?: number; cursor?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/communities/{id}/messages", { params: { path: { id: communityId }, query } }),
    pagedListSchema(chatMessageSchema),
  );
}

export async function sendCommunityMessage(communityId: string, input: ChatMessageInput) {
  return apiFetch(
    () => apiClient.POST("/api/v1/communities/{id}/messages", { params: { path: { id: communityId } }, body: input }),
    chatMessageSchema,
  );
}

export async function editCommunityMessage(communityId: string, messageId: string, body: string) {
  return apiFetch(
    () => apiClient.PATCH("/api/v1/communities/{id}/messages/{messageId}", {
      params: { path: { id: communityId, messageId } },
      body: { body },
    }),
    chatMessageSchema,
  );
}

export async function deleteCommunityMessage(communityId: string, messageId: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/communities/{id}/messages/{messageId}", {
      params: { path: { id: communityId, messageId } },
    }),
    chatMessageSchema,
  );
}

export async function markCommunityRead(communityId: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/communities/{id}/read", { params: { path: { id: communityId } } }),
    z.object({ community_id: z.string().uuid(), last_read_at: z.string().datetime({ offset: true }) }).passthrough(),
  );
}

export async function listDmConversations() {
  return apiFetch(
    () => apiClient.GET("/api/v1/dms"),
    bareList(dmConversationSchema).extend({ schema_ready: z.boolean().optional() }),
  );
}

export async function createOrOpenDm(recipientId: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/dms", { body: { recipient_id: recipientId } }),
    dmConversationSchema,
  );
}

const dmMessagesPageSchema = pagedListSchema(chatMessageSchema).extend({
  conversation: z.object({
    id: z.string().uuid(),
    peer_id: z.string().uuid(),
    other_last_read_at: z.string().datetime({ offset: true }),
    blocked_by_me: z.boolean(),
    blocked_me: z.boolean(),
  }).passthrough(),
});

export async function listDmMessages(conversationId: string, query: { limit?: number; cursor?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/dms/{id}/messages", { params: { path: { id: conversationId }, query } }),
    dmMessagesPageSchema,
  );
}

export async function sendDmMessage(conversationId: string, input: ChatMessageInput) {
  return apiFetch(
    () => apiClient.POST("/api/v1/dms/{id}/messages", { params: { path: { id: conversationId } }, body: input }),
    chatMessageSchema,
  );
}

export async function editDmMessage(conversationId: string, messageId: string, body: string) {
  return apiFetch(
    () => apiClient.PATCH("/api/v1/dms/{id}/messages/{messageId}", {
      params: { path: { id: conversationId, messageId } },
      body: { body },
    }),
    chatMessageSchema,
  );
}

export async function deleteDmMessage(conversationId: string, messageId: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/dms/{id}/messages/{messageId}", {
      params: { path: { id: conversationId, messageId } },
    }),
    chatMessageSchema,
  );
}

export async function markDmRead(conversationId: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/dms/{id}/read", { params: { path: { id: conversationId } } }),
    z.object({ conversation_id: z.string().uuid(), last_read_at: z.string().datetime({ offset: true }) }).passthrough(),
  );
}

export async function listBlocks() {
  return apiFetch(
    () => apiClient.GET("/api/v1/blocks"),
    bareList(z.object({
      user_id: z.string().uuid(),
      created_at: z.string().datetime({ offset: true }),
      profile: chatMemberProfileSchema,
    }).passthrough()),
  );
}

export async function blockUser(userId: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/blocks", { body: { user_id: userId } }),
    z.object({ blocker_id: z.string().uuid(), blocked_id: z.string().uuid() }).passthrough(),
  );
}

export async function unblockUser(userId: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/blocks/{userId}", { params: { path: { userId } } }),
    emptyResponseSchema,
  );
}

export async function uploadChatAttachment(scope: "community" | "dm", targetId: string, file: File) {
  const form = new FormData();
  form.append("scope", scope);
  form.append("target_id", targetId);
  form.append("file", file);
  const response = await apiRequest("/api/v1/chat/attachments/upload", { method: "POST", body: form });
  return apiFetch(async () => ({ response }), chatAttachmentUploadSchema);
}

export async function getChatAttachmentUrl(scope: "community" | "dm", messageId: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/chat/attachments/url", { params: { query: { scope, message_id: messageId } } }),
    z.object({ url: z.string().url(), expires_in: z.number().int() }),
  );
}

export async function listPosts(query: {
  community_id?: string;
  q?: string;
  sort?: "new" | "top" | "unanswered";
  limit?: number;
  cursor?: string;
} = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/posts", { params: { query } }), pagedListSchema(postSchema));
}

export async function createPost(input: {
  community_id: string;
  title: string;
  body: string;
  tags: string[];
  is_anonymous: boolean;
}) {
  return apiFetch(() => apiClient.POST("/api/v1/posts", { body: input }), z.object({
    id: z.string().uuid(),
    community_id: z.string().uuid(),
    title: z.string(),
    body: z.string(),
    tags: z.array(z.string()),
    is_anonymous: z.boolean(),
    status: z.string(),
    created_at: z.string().datetime({ offset: true }),
  }).passthrough());
}

export async function getPost(id: string) {
  return apiFetch(() => apiClient.GET("/api/v1/posts/{id}", { params: { path: { id } } }), postSchema);
}

export async function listComments(postId: string) {
  return apiFetch(() => apiClient.GET("/api/v1/posts/{id}/comments", { params: { path: { id: postId } } }), bareList(commentSchema));
}

export async function createComment(postId: string, input: { body: string; parent_id?: string }) {
  return apiFetch(
    () => apiClient.POST("/api/v1/posts/{id}/comments", { params: { path: { id: postId } }, body: input }),
    z.object({
      id: z.string().uuid(),
      post_id: z.string().uuid(),
      parent_id: z.string().uuid().nullable(),
      author_id: z.string().uuid(),
      body: z.string(),
      is_accepted: z.boolean(),
      helpful_count: z.number().int(),
      created_at: z.string().datetime({ offset: true }),
    }).passthrough(),
  );
}

export async function markHelpful(commentId: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/comments/{id}/helpful", { params: { path: { id: commentId } } }),
    z.object({ comment_id: z.string().uuid() }).passthrough(),
  );
}

export async function removeHelpful(commentId: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/comments/{id}/helpful", { params: { path: { id: commentId } } }),
    emptyResponseSchema,
  );
}

export async function acceptAnswer(postId: string, commentId: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/posts/{id}/accept-answer", { params: { path: { id: postId } }, body: { comment_id: commentId } }),
    z.object({ post_id: z.string().uuid(), accepted_answer_id: z.string().uuid() }).passthrough(),
  );
}

export async function listReferrals(query: {
  company?: string;
  location?: string;
  job_type?: "full_time" | "internship";
  limit?: number;
  cursor?: string;
} = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/referrals", { params: { query } }), pagedListSchema(referralSchema));
}

export async function createReferral(input: {
  company: string;
  role_title: string;
  location?: string | null;
  work_mode?: string | null;
  job_type: "full_time" | "internship";
  description: string;
  eligibility: Record<string, unknown>;
  apply_method: "in_platform" | "external_link" | "email";
  external_url?: string | null;
  deadline?: string | null;
  slots_available?: number | null;
}) {
  return apiFetch(() => apiClient.POST("/api/v1/referrals", { body: input }), referralSchema);
}

export async function applyToReferral(id: string, input: { note: string; resume_path?: string }) {
  return apiFetch(
    () => apiClient.POST("/api/v1/referrals/{id}/applications", { params: { path: { id } }, body: input }),
    z.object({ id: z.string().uuid(), post_id: z.string().uuid(), note: z.string(), status: z.string() }).passthrough(),
  );
}

export async function updateReferralApplication(id: string, applicationId: string, status: "shortlisted" | "referred" | "rejected") {
  return apiFetch(
    () => apiClient.PATCH("/api/v1/referrals/{id}/applications/{applicationId}", {
      params: { path: { id, applicationId } },
      body: { status },
    }),
    z.object({ id: z.string().uuid(), status: z.string() }).passthrough(),
  );
}

export async function listReferralApplications(id: string) {
  const applicationSchema = z.object({
    id: z.string().uuid(),
    post_id: z.string().uuid(),
    applicant_id: z.string().uuid(),
    note: z.string(),
    resume_url: z.string().nullable(),
    status: z.string(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  }).passthrough();
  return apiFetch(
    () => apiClient.GET("/api/v1/referrals/{id}/applications", { params: { path: { id } } }),
    bareList(applicationSchema),
  );
}

export async function listNotifications(query: { unread?: "true" | "false"; limit?: number; cursor?: string } = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/notifications", { params: { query } }), pagedListSchema(notificationSchema));
}

export async function markNotificationRead(id: string) {
  const response = await apiRequest(`/api/v1/notifications/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ read: true }),
  });
  return apiFetch(
    async () => ({ response }),
    z.object({ id: z.string().uuid(), read_at: z.string().datetime({ offset: true }) }).passthrough(),
  );
}

export async function listMentorAvailability(id: string, query: { from?: string; to?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/mentors/{id}/availability", { params: { path: { id }, query } }),
    bareList(availabilitySchema),
  );
}

export async function getMentorStats(id: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/mentors/{id}/stats", { params: { path: { id } } }),
    z.union([mentorStatsSchema, z.null()]),
  );
}

const mentorProfileSchema = z.object({
  user_id: z.string().uuid(),
  topics: z.array(z.string()),
  bio_for_mentoring: z.string(),
  session_length_minutes: z.number().int(),
  timezone: z.string(),
  is_accepting_requests: z.boolean(),
  created_at: z.string().datetime({ offset: true }),
  updated_at: z.string().datetime({ offset: true }),
}).passthrough();
const weeklyRuleSchema = z.object({
  id: z.string().uuid(),
  day_of_week: z.number().int(),
  starts_at: z.string(),
  ends_at: z.string(),
  timezone: z.string(),
  active: z.boolean(),
  created_at: z.string().datetime({ offset: true }),
}).passthrough();
const mentorReviewSchema = z.object({
  id: z.string().uuid(),
  booking_id: z.string().uuid(),
  rating: z.number().int(),
  comment: z.string(),
  reviewer_id: z.string().uuid(),
  created_at: z.string().datetime({ offset: true }),
}).passthrough();

export async function listMentorReviews(id: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/mentors/{id}/reviews", { params: { path: { id } } }),
    bareList(mentorReviewSchema),
  );
}

export async function getMyMentorProfile() {
  return apiFetch(
    () => apiClient.GET("/api/v1/me/mentor-profile"),
    z.union([mentorProfileSchema, z.null()]),
  );
}

export async function saveMyMentorProfile(input: {
  topics: string[];
  bio_for_mentoring: string;
  session_length_minutes: number;
  timezone: string;
  is_accepting_requests: boolean;
}) {
  return apiFetch(() => apiClient.PUT("/api/v1/me/mentor-profile", { body: input }), mentorProfileSchema);
}

export async function getMyAvailability() {
  return apiFetch(
    () => apiClient.GET("/api/v1/me/mentor-profile/availability"),
    bareList(availabilitySchema.extend({ is_booked: z.boolean() })),
  );
}

export async function createAvailability(input: { starts_at: string; ends_at: string }) {
  return apiFetch(
    () => apiClient.POST("/api/v1/me/mentor-profile/availability", { body: input }),
    availabilitySchema.extend({ is_booked: z.boolean() }),
  );
}

export async function removeAvailability(id: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/me/mentor-profile/availability/{id}", { params: { path: { id } } }),
    emptyResponseSchema,
  );
}

export async function getWeeklyRules() {
  return apiFetch(
    () => apiClient.GET("/api/v1/me/mentor-profile/availability/rules"),
    bareList(weeklyRuleSchema),
  );
}

export async function createWeeklyRule(input: {
  day_of_week: number;
  starts_at: string;
  ends_at: string;
  timezone: string;
}) {
  return apiFetch(
    () => apiClient.POST("/api/v1/me/mentor-profile/availability/rules", { body: input }),
    weeklyRuleSchema.passthrough(),
  );
}

export async function updateWeeklyRule(id: string, input: {
  day_of_week: number;
  starts_at: string;
  ends_at: string;
  timezone: string;
}) {
  return apiFetch(
    () => apiClient.PATCH("/api/v1/me/mentor-profile/availability/rules/{id}", { params: { path: { id } }, body: input }),
    weeklyRuleSchema,
  );
}

export async function removeWeeklyRule(id: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/me/mentor-profile/availability/rules/{id}", { params: { path: { id } } }),
    emptyResponseSchema,
  );
}

export async function transitionBooking(id: string, input: {
  status: "accepted" | "declined" | "cancelled" | "completed" | "no_show";
  decline_reason: string;
  meeting_link?: string;
}) {
  return apiFetch(
    () => apiClient.POST("/api/v1/bookings/{id}/transition", { params: { path: { id } }, body: input }),
    z.object({ id: z.string().uuid(), status: z.string() }).passthrough(),
  );
}

export async function requestBooking(input: { mentor_id: string; slot_id: string; topic: string; message: string }) {
  return apiFetch(() => apiClient.POST("/api/v1/bookings", { body: input }), z.object({
    id: z.string().uuid(),
    mentor_id: z.string().uuid(),
    mentee_id: z.string().uuid(),
    status: z.string(),
  }).passthrough());
}

const adminUserSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().nullable(),
  member_type: z.enum(["student", "alumni"]).nullable(),
  alumni_category: z.string().nullable(),
  branch: z.string().nullable(),
  graduation_year: z.number().int().nullable(),
  current_company: z.string().nullable(),
  role: z.enum(["member", "moderator", "admin"]),
  status: z.enum(["active", "suspended", "banned"]),
  is_verified: z.boolean(),
  verified_at: z.string().nullable(),
  onboarding_completed: z.boolean(),
  created_at: z.string().datetime({ offset: true }),
  last_seen_at: z.string().nullable(),
}).passthrough();
const adminVerificationSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  full_name: z.string(),
  roll_number: z.string(),
  degree: z.string(),
  branch: z.string(),
  admission_year: z.number().int(),
  graduation_year: z.number().int(),
  proof_path: z.string().nullable(),
  status: z.enum(["pending", "approved", "rejected"]),
  created_at: z.string().datetime({ offset: true }),
}).passthrough();
const reportItemSchema = z.object({
  id: z.string().uuid(),
  reporter_id: z.string().uuid(),
  target_type: z.string(),
  target_id: z.string().uuid(),
  target_preview: z.string().nullable().optional(),
  reason: z.string(),
  details: z.string(),
  status: z.string(),
  resolved_by: z.string().uuid().nullable(),
  resolution_note: z.string().nullable(),
  created_at: z.string().datetime({ offset: true }),
  updated_at: z.string().datetime({ offset: true }),
}).passthrough();
const auditItemSchema = z.object({
  id: z.string().uuid(),
  actor_id: z.string().uuid().nullable(),
  action: z.string(),
  entity: z.string(),
  entity_id: z.string().uuid().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  ip: z.string().nullable(),
  created_at: z.string().datetime({ offset: true }),
}).passthrough();

export async function getAdminStats() {
  return apiFetch(() => apiClient.GET("/api/v1/admin/stats"), z.object({
    verified_users: z.number().int(),
    daily_active_users: z.number().int(),
    posts: z.number().int(),
    bookings: z.number().int(),
    referrals: z.number().int(),
    open_reports: z.number().int(),
  }).passthrough());
}

export async function listAdminUsers(query: {
  q?: string;
  role?: "member" | "moderator" | "admin";
  status?: "active" | "suspended" | "banned";
  member_type?: "student" | "alumni";
  limit?: number;
  cursor?: string;
} = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/admin/users", { params: { query } }), pagedListSchema(adminUserSchema));
}

export async function changeUserRole(user_id: string, role: "member" | "moderator" | "admin") {
  return apiFetch(
    () => apiClient.POST("/api/v1/admin/users/role", { body: { user_id, role } }),
    z.object({ user_id: z.string().uuid(), role: z.enum(["member", "moderator", "admin"]) }).passthrough(),
  );
}

export async function listAdminVerifications(query: { status?: "pending" | "approved" | "rejected"; limit?: number; cursor?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/admin/verification-requests", { params: { query } }),
    pagedListSchema(adminVerificationSchema),
  );
}

export async function getVerificationProofUrl(request_id: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/admin/verification-requests/proof-url", { body: { request_id } }),
    z.object({ signed_url: z.string().url(), expires_in: z.number().int() }).passthrough(),
  );
}

export async function decideVerification(request_id: string, action: "approved" | "rejected", reason: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/admin/verification-requests", { body: { request_id, action, reason } }),
    z.object({ status: z.enum(["approved", "rejected"]) }).passthrough(),
  );
}

export async function listModerationReports(query: { status?: "open" | "reviewing" | "resolved" | "dismissed"; limit?: number; cursor?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/moderation/reports", { params: { query } }),
    pagedListSchema(reportItemSchema),
  );
}

export async function resolveReport(report_id: string, status: "reviewing" | "resolved" | "dismissed", resolution_note: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/moderation/reports/resolve", { body: { report_id, status, resolution_note } }),
    z.object({ id: z.string().uuid(), status: z.string() }).passthrough(),
  );
}

export async function applyModerationAction(input: {
  target_type: "user" | "profile" | "post" | "comment" | "referral" | "community_message" | "dm_message";
  target_id: string;
  action: "hide" | "restore" | "warn" | "suspend" | "ban" | "unban" | "revoke_verification";
  reason: string;
  expires_at?: string;
}) {
  return apiFetch(
    () => apiClient.POST("/api/v1/moderation/actions", { body: input }),
    z.object({ id: z.string().uuid(), target_type: z.string(), action: z.string() }).passthrough(),
  );
}

export async function listAuditLogs(query: { entity?: string; action?: string; limit?: number; cursor?: string } = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/admin/audit-logs", { params: { query } }),
    pagedListSchema(auditItemSchema),
  );
}

export async function submitReport(input: {
  target_type: "user" | "post" | "comment" | "referral" | "profile" | "community_message" | "dm_message";
  target_id: string;
  reason: "spam" | "harassment" | "fake_profile" | "inappropriate" | "scam" | "other";
  details: string;
}) {
  return apiFetch(
    () => apiClient.POST("/api/v1/reports", { body: input }),
    z.object({ id: z.string().uuid(), status: z.string() }).passthrough(),
  );
}

export async function listExperiences(query: {
  category?: "placement" | "interview";
  company?: string;
  q?: string;
  sort?: "new" | "helpful";
  limit?: number;
  cursor?: string;
} = {}) {
  return apiFetch(
    () => apiClient.GET("/api/v1/experiences", { params: { query } }),
    pagedListSchema(experienceSchema),
  );
}

export async function createExperience(input: {
  category: "placement" | "interview";
  company: string;
  role_title: string;
  title: string;
  body: string;
  tags: string[];
  is_anonymous: boolean;
}) {
  return apiFetch(
    () => apiClient.POST("/api/v1/experiences", { body: input }),
    experienceSchema,
  );
}

export async function markExperienceHelpful(id: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/experiences/{id}/helpful", { params: { path: { id } } }),
    z.object({ id: z.string().uuid(), experience_id: z.string().uuid() }).passthrough(),
  );
}

export async function removeExperienceHelpful(id: string) {
  return apiFetch(
    () => apiClient.DELETE("/api/v1/experiences/{id}/helpful", { params: { path: { id } } }),
    emptyResponseSchema,
  );
}

export async function listStartups(query: {
  q?: string;
  industry?: string;
  stage?: "idea" | "pre_seed" | "seed" | "series_a" | "growth" | "bootstrapped";
  limit?: number;
  cursor?: string;
} = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/startups", { params: { query } }), pagedListSchema(startupSchema));
}

export async function createStartup(input: {
  name: string;
  tagline: string;
  description: string;
  industry: string;
  stage: "idea" | "pre_seed" | "seed" | "series_a" | "growth" | "bootstrapped";
  location?: string | null;
  website?: string | null;
  looking_for: string[];
  is_listed: boolean;
}) {
  return apiFetch(() => apiClient.POST("/api/v1/startups", { body: input }), startupSchema);
}

export async function listEvents(query: {
  q?: string;
  from?: string;
  cursor?: string;
  limit?: number;
} = {}) {
  return apiFetch(() => apiClient.GET("/api/v1/events", { params: { query } }), pagedListSchema(eventSchema));
}

export async function createEvent(input: {
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  location?: string | null;
  meeting_url?: string | null;
  capacity?: number | null;
}) {
  return apiFetch(() => apiClient.POST("/api/v1/events", { body: input }), eventSchema);
}

export async function rsvpToEvent(id: string, status: "going" | "interested" | "cancelled") {
  return apiFetch(
    () => apiClient.POST("/api/v1/events/{id}/rsvp", { params: { path: { id } }, body: { status } }),
    z.object({
      id: z.string().uuid(),
      event_id: z.string().uuid(),
      user_id: z.string().uuid(),
      status: z.enum(["going", "interested", "cancelled"]),
    }).passthrough(),
  );
}

export async function listResumeReviews(view: "mine" | "open" = "mine") {
  return apiFetch(
    () => apiClient.GET("/api/v1/resume-reviews", { params: { query: { view } } }),
    pagedListSchema(resumeReviewSchema),
  );
}

export async function uploadResume(file: File) {
  const form = new FormData();
  form.append("resume", file);
  const response = await apiRequest("/api/v1/resume-reviews/upload", { method: "POST", body: form });
  return apiFetch(async () => ({ response }), z.object({
    resume_path: z.string(),
    file_name: z.string(),
    size: z.number().int(),
  }));
}

export async function createResumeReview(input: { resume_path: string; request_message: string }) {
  return apiFetch(() => apiClient.POST("/api/v1/resume-reviews", { body: input }), resumeReviewSchema);
}

export async function getResumeReviewUrl(id: string) {
  return apiFetch(
    () => apiClient.GET("/api/v1/resume-reviews/{id}/resume-url", { params: { path: { id } } }),
    z.object({ url: z.string().url(), expires_in: z.number().int() }),
  );
}

export async function claimResumeReview(id: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/resume-reviews/{id}/claim", { params: { path: { id } } }),
    resumeReviewSchema,
  );
}

export async function completeResumeReview(id: string, feedback: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/resume-reviews/{id}/complete", { params: { path: { id } }, body: { feedback } }),
    resumeReviewSchema,
  );
}

export async function cancelResumeReview(id: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/resume-reviews/{id}/cancel", { params: { path: { id } } }),
    resumeReviewSchema,
  );
}

const appealSchema = z.object({
  id: z.string().uuid(),
  moderation_action_id: z.string().uuid(),
  reason: z.string(),
  status: z.string(),
  decision_note: z.string().nullable().optional(),
  created_at: z.string().datetime({ offset: true }),
  resolved_at: z.string().datetime({ offset: true }).nullable().optional(),
}).passthrough();

export async function listMyAppeals() {
  return apiFetch(() => apiClient.GET("/api/v1/moderation/appeals"), bareList(appealSchema));
}

export async function submitAppeal(input: { moderation_action_id: string; reason: string }) {
  return apiFetch(
    () => apiClient.POST("/api/v1/moderation/appeals", { body: input }),
    z.object({
      id: z.string().uuid(),
      moderation_action_id: z.string().uuid(),
      reason: z.string(),
      status: z.string(),
      created_at: z.string().datetime({ offset: true }),
    }).passthrough(),
  );
}

const homeFeedSchema = z.object({
  introductions: introductionsListSchema,
  posts: pagedListSchema(postSchema),
  mentors: pagedListSchema(memberSchema),
  referrals: pagedListSchema(referralSchema),
  events: pagedListSchema(eventSchema),
}).passthrough();

export async function getHomeFeed() {
  return apiFetch(
    async () => ({ response: await apiRequest("/api/v1/home", { method: "GET" }) }),
    homeFeedSchema,
  );
}
