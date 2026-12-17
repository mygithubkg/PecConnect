import { OpenAPIRegistry, OpenApiGeneratorV3, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { adminUserListQuerySchema, auditListQuerySchema, roleChangeSchema } from "@/schemas/admin";
import { bookingCreateSchema, bookingTransitionSchema } from "@/schemas/booking";
import {
  blockCreateSchema,
  chatAttachmentUploadSchema,
  chatAttachmentUrlQuerySchema,
  chatMessageCreateSchema,
  chatMessageUpdateSchema,
  chatMessagesQuerySchema,
  dmCreateSchema,
} from "@/schemas/chat";
import {
  communitiesListQuerySchema,
  communityCreateSchema,
  communityMembersQuerySchema,
  communityUpdateSchema,
} from "@/schemas/community";
import { introductionFeedQuerySchema } from "@/schemas/introduction";
import { introductionSchema, onboardingCompleteSchema } from "@/schemas/me";
import { memberListQuerySchema } from "@/schemas/members";
import { mentorAvailabilityQuerySchema, mentorProfileSchema, reviewSchema, availabilitySlotSchema, weeklyRuleSchema } from "@/schemas/mentor";
import { notificationListQuerySchema, reportCreateSchema, reportDecisionSchema, reportListQuerySchema, moderationActionSchema, appealSchema } from "@/schemas/moderation";
import { acceptAnswerSchema, commentCreateSchema, postCreateSchema, postListQuerySchema, postUpdateSchema } from "@/schemas/post";
import { profileUpdateSchema, consentSchema, privacySchema } from "@/schemas/profile";
import { applicationDecisionSchema, referralApplicationSchema, referralCreateSchema, referralListQuerySchema, referralUpdateSchema } from "@/schemas/referral";
import { otpSendSchema, otpVerifySchema, verificationDecisionSchema, verificationListQuerySchema, verificationRequestSchema } from "@/schemas/verification";
import {
  eventCreateSchema,
  eventListQuerySchema,
  eventRsvpSchema,
  eventUpdateSchema,
  experienceCreateSchema,
  experienceListQuerySchema,
  experienceUpdateSchema,
  leaderboardQuerySchema,
  resumeReviewCompleteSchema,
  resumeReviewCreateSchema,
  resumeReviewListQuerySchema,
  resumeUploadSchema,
  startupCreateSchema,
  startupListQuerySchema,
  startupUpdateSchema,
} from "@/schemas/phase-two";

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();
registry.register("Error", z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
  requestId: z.string(),
}));
const bearerAuth = registry.registerComponent("securitySchemes", "BearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});
const protectedSecurity = [{ [bearerAuth.name]: [] }];
const pathParamSchema = (path: string) => {
  const names = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
  return names.length ? z.object(Object.fromEntries(names.map((name) => [name, z.string().uuid()]))) : undefined;
};

function registerRoute(
  method: "get" | "post" | "put" | "patch" | "delete",
  path: string,
  summary: string,
  options: { body?: z.ZodType; bodyContentType?: string; query?: z.ZodObject<z.ZodRawShape>; public?: boolean; success?: number } = {},
) {
  const params = pathParamSchema(path);
  const request = params || options.body || options.query
    ? {
        ...(params ? { params } : {}),
        ...(options.query ? { query: options.query } : {}),
        ...(options.body ? { body: { content: { [options.bodyContentType ?? "application/json"]: { schema: options.body } } } } : {}),
      }
    : undefined;
  registry.registerPath({
    method,
    path,
    summary,
    ...(options.public ? {} : { security: protectedSecurity }),
    ...(request ? { request } : {}),
    responses: {
      [options.success ?? 200]: { description: "Successful response" },
      400: { description: "Validation error" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden or verification required" },
    },
  });
}

registerRoute("get", "/api/health", "Health check", { public: true });
registerRoute("get", "/api/v1/health", "Versioned health check", { public: true });
registerRoute("get", "/api/v1/home", "Get aggregated home feed");
registerRoute("get", "/api/v1/me", "Get own profile");
registerRoute("patch", "/api/v1/me", "Update own profile", { body: profileUpdateSchema });
registerRoute("delete", "/api/v1/me", "Delete own account");
registerRoute("post", "/api/v1/me/onboarding/complete", "Complete onboarding", { body: onboardingCompleteSchema });
registerRoute("get", "/api/v1/me/export", "Export account data");
registerRoute("get", "/api/v1/me/privacy", "Get privacy preferences");
registerRoute("put", "/api/v1/me/privacy", "Update privacy preferences", { body: privacySchema });
registerRoute("get", "/api/v1/me/consents", "List accepted consent versions");
registerRoute("post", "/api/v1/me/consents", "Accept a terms or privacy document", { body: consentSchema, success: 201 });
registerRoute("put", "/api/v1/me/introduction", "Update introduction", { body: introductionSchema });
registerRoute("get", "/api/v1/introductions", "List member introductions", { query: introductionFeedQuerySchema });

registerRoute("post", "/api/v1/verification/otp/send", "Send verification email code", { body: otpSendSchema, success: 202 });
registerRoute("post", "/api/v1/verification/otp/verify", "Verify PEC email code", { body: otpVerifySchema });
registerRoute("get", "/api/v1/verification/requests", "List own verification requests");
registerRoute("post", "/api/v1/verification/requests", "Create manual verification request", { body: verificationRequestSchema, success: 201 });
registerRoute("get", "/api/v1/admin/verification-requests", "List manual verification requests", { query: verificationListQuerySchema });
registerRoute("post", "/api/v1/admin/verification-requests", "Approve or reject a verification request", { body: verificationDecisionSchema });
registerRoute("post", "/api/v1/admin/verification-requests/proof-url", "Create a short-lived proof link", { body: z.object({ request_id: z.string().uuid() }) });

registerRoute("get", "/api/v1/members", "Search verified member directory", { query: memberListQuerySchema });
registerRoute("get", "/api/v1/members/{id}", "Get privacy-filtered member profile");
registerRoute("get", "/api/v1/members/{id}/shared-context", "Get shared communities and PEC context with a member");
registerRoute("get", "/api/v1/members/{id}/recognition", "Get a member's reputation and badges");
registerRoute("get", "/api/v1/leaderboard", "List community reputation rankings", { query: leaderboardQuerySchema });
registerRoute("get", "/api/v1/communities", "List communities", { query: communitiesListQuerySchema });
registerRoute("post", "/api/v1/communities", "Create a community (admin only)", { body: communityCreateSchema, success: 201 });
registerRoute("post", "/api/v1/communities/{id}/membership", "Join a community", { success: 201 });
registerRoute("delete", "/api/v1/communities/{id}/membership", "Leave a community");
registerRoute("get", "/api/v1/communities/{id}/members", "List community members with privacy-filtered profiles", { query: communityMembersQuerySchema });
registerRoute("patch", "/api/v1/communities/{id}", "Update or archive a community (admin only)", { body: communityUpdateSchema });
registerRoute("get", "/api/v1/communities/{id}/messages", "List community real-time chat messages", { query: chatMessagesQuerySchema });
registerRoute("post", "/api/v1/communities/{id}/messages", "Send a community chat message", { body: chatMessageCreateSchema, success: 201 });
registerRoute("patch", "/api/v1/communities/{id}/messages/{messageId}", "Edit own community chat message", { body: chatMessageUpdateSchema });
registerRoute("delete", "/api/v1/communities/{id}/messages/{messageId}", "Delete a community chat message");
registerRoute("post", "/api/v1/communities/{id}/read", "Mark community chat messages as read");

registerRoute("get", "/api/v1/dms", "List direct message conversations");
registerRoute("post", "/api/v1/dms", "Start or open a 1-on-1 direct message conversation", { body: dmCreateSchema, success: 201 });
registerRoute("get", "/api/v1/dms/{id}/messages", "List direct messages in a conversation", { query: chatMessagesQuerySchema });
registerRoute("post", "/api/v1/dms/{id}/messages", "Send a direct message", { body: chatMessageCreateSchema, success: 201 });
registerRoute("patch", "/api/v1/dms/{id}/messages/{messageId}", "Edit own direct message", { body: chatMessageUpdateSchema });
registerRoute("delete", "/api/v1/dms/{id}/messages/{messageId}", "Delete a direct message");
registerRoute("post", "/api/v1/dms/{id}/read", "Mark direct messages as read");

registerRoute("get", "/api/v1/blocks", "List blocked members");
registerRoute("post", "/api/v1/blocks", "Block a member from direct messaging", { body: blockCreateSchema, success: 201 });
registerRoute("delete", "/api/v1/blocks/{userId}", "Unblock a member");

registerRoute("post", "/api/v1/chat/attachments/upload", "Upload an attachment for community or direct chat", {
  body: chatAttachmentUploadSchema,
  bodyContentType: "multipart/form-data",
  success: 201,
});
registerRoute("get", "/api/v1/chat/attachments/url", "Get a short-lived signed URL for a chat attachment", { query: chatAttachmentUrlQuerySchema });

registerRoute("get", "/api/v1/posts", "List and search posts", { query: postListQuerySchema });
registerRoute("post", "/api/v1/posts", "Create a community post", { body: postCreateSchema, success: 201 });
registerRoute("get", "/api/v1/posts/{id}", "Get a post");
registerRoute("patch", "/api/v1/posts/{id}", "Edit own post", { body: postUpdateSchema });
registerRoute("delete", "/api/v1/posts/{id}", "Delete own post");
registerRoute("post", "/api/v1/posts/{id}/close", "Close own post");
registerRoute("post", "/api/v1/posts/{id}/accept-answer", "Accept a post answer", { body: acceptAnswerSchema });
registerRoute("get", "/api/v1/posts/{id}/comments", "List post comments");
registerRoute("post", "/api/v1/posts/{id}/comments", "Create a comment", { body: commentCreateSchema, success: 201 });
registerRoute("patch", "/api/v1/comments/{id}", "Edit own comment", { body: z.object({ body: z.string().min(1).max(10000) }) });
registerRoute("delete", "/api/v1/comments/{id}", "Delete own comment");
registerRoute("post", "/api/v1/comments/{id}/helpful", "Mark an answer helpful", { success: 201 });
registerRoute("delete", "/api/v1/comments/{id}/helpful", "Remove helpful mark");

registerRoute("post", "/api/v1/bookings", "Request a mentoring session", { body: bookingCreateSchema, success: 201 });
registerRoute("post", "/api/v1/bookings/{id}/transition", "Transition a booking", { body: bookingTransitionSchema });
registerRoute("post", "/api/v1/bookings/{id}/reviews", "Review a completed mentoring session", { body: reviewSchema, success: 201 });
registerRoute("get", "/api/v1/me/mentor-profile", "Get own mentor profile");
registerRoute("put", "/api/v1/me/mentor-profile", "Create or update mentor profile", { body: mentorProfileSchema });
registerRoute("delete", "/api/v1/me/mentor-profile", "Stop accepting mentoring requests");
registerRoute("get", "/api/v1/me/mentor-profile/availability", "List own availability slots");
registerRoute("post", "/api/v1/me/mentor-profile/availability", "Create an availability slot", { body: availabilitySlotSchema, success: 201 });
registerRoute("get", "/api/v1/me/mentor-profile/availability/rules", "List weekly availability rules");
registerRoute("post", "/api/v1/me/mentor-profile/availability/rules", "Create a weekly availability rule", { body: weeklyRuleSchema, success: 201 });
registerRoute("delete", "/api/v1/me/mentor-profile/availability/{id}", "Delete own availability slot");
registerRoute("patch", "/api/v1/me/mentor-profile/availability/rules/{id}", "Update weekly availability rule", { body: weeklyRuleSchema });
registerRoute("delete", "/api/v1/me/mentor-profile/availability/rules/{id}", "Delete weekly availability rule");
registerRoute("get", "/api/v1/mentors/{id}/availability", "Get mentor availability", { query: mentorAvailabilityQuerySchema });
registerRoute("get", "/api/v1/mentors/{id}/stats", "Get mentor statistics");
registerRoute("get", "/api/v1/mentors/{id}/reviews", "List mentor reviews");

registerRoute("get", "/api/v1/referrals", "List open referral posts", { query: referralListQuerySchema });
registerRoute("post", "/api/v1/referrals", "Create referral post", { body: referralCreateSchema, success: 201 });
registerRoute("get", "/api/v1/referrals/{id}/applications", "List referral applications");
registerRoute("post", "/api/v1/referrals/{id}/applications", "Apply to a referral", { body: referralApplicationSchema, success: 201 });
registerRoute("patch", "/api/v1/referrals/{id}/applications/{applicationId}", "Update applicant status", { body: applicationDecisionSchema });
registerRoute("patch", "/api/v1/referrals/{id}", "Update own referral", { body: referralUpdateSchema });
registerRoute("delete", "/api/v1/referrals/{id}", "Delete own referral");
registerRoute("post", "/api/v1/referral-applications/{id}/withdraw", "Withdraw a referral application");

registerRoute("get", "/api/v1/experiences", "List placement and interview experiences", { query: experienceListQuerySchema });
registerRoute("post", "/api/v1/experiences", "Share a placement or interview experience", { body: experienceCreateSchema, success: 201 });
registerRoute("get", "/api/v1/experiences/{id}", "Get a placement or interview experience");
registerRoute("patch", "/api/v1/experiences/{id}", "Edit own experience", { body: experienceUpdateSchema });
registerRoute("delete", "/api/v1/experiences/{id}", "Delete own experience");
registerRoute("post", "/api/v1/experiences/{id}/helpful", "Mark an experience helpful", { success: 201 });
registerRoute("delete", "/api/v1/experiences/{id}/helpful", "Remove an experience helpful mark");

registerRoute("get", "/api/v1/startups", "List verified PEC startups", { query: startupListQuerySchema });
registerRoute("post", "/api/v1/startups", "List a PEC startup", { body: startupCreateSchema, success: 201 });
registerRoute("get", "/api/v1/startups/{id}", "Get a listed startup");
registerRoute("patch", "/api/v1/startups/{id}", "Update own startup listing", { body: startupUpdateSchema });
registerRoute("delete", "/api/v1/startups/{id}", "Remove own startup listing");

registerRoute("get", "/api/v1/events", "List upcoming PEC events", { query: eventListQuerySchema });
registerRoute("post", "/api/v1/events", "Create a PEC event", { body: eventCreateSchema, success: 201 });
registerRoute("get", "/api/v1/events/{id}", "Get a PEC event");
registerRoute("patch", "/api/v1/events/{id}", "Update or cancel own event", { body: eventUpdateSchema });
registerRoute("delete", "/api/v1/events/{id}", "Delete own event");
registerRoute("post", "/api/v1/events/{id}/rsvp", "RSVP to an event", { body: eventRsvpSchema });

registerRoute("get", "/api/v1/resume-reviews", "List own or available resume-review requests", { query: resumeReviewListQuerySchema });
registerRoute("post", "/api/v1/resume-reviews/upload", "Upload a private resume for review", {
  body: resumeUploadSchema,
  bodyContentType: "multipart/form-data",
  success: 201,
});
registerRoute("post", "/api/v1/resume-reviews", "Request a resume review", { body: resumeReviewCreateSchema, success: 201 });
registerRoute("get", "/api/v1/resume-reviews/{id}/resume-url", "Get a short-lived participant resume link");
registerRoute("post", "/api/v1/resume-reviews/{id}/claim", "Claim an available resume-review request");
registerRoute("post", "/api/v1/resume-reviews/{id}/complete", "Complete a claimed resume review", { body: resumeReviewCompleteSchema });
registerRoute("post", "/api/v1/resume-reviews/{id}/cancel", "Cancel an unclaimed resume-review request");

registerRoute("post", "/api/v1/reports", "Report a user or content", { body: reportCreateSchema, success: 201 });
registerRoute("get", "/api/v1/moderation/reports", "List moderation reports", { query: reportListQuerySchema });
registerRoute("post", "/api/v1/moderation/reports/resolve", "Update report review status", { body: reportDecisionSchema });
registerRoute("post", "/api/v1/moderation/actions", "Apply a moderation action", { body: moderationActionSchema, success: 201 });
registerRoute("get", "/api/v1/moderation/appeals", "List own moderation appeals");
registerRoute("post", "/api/v1/moderation/appeals", "Appeal a moderation action", { body: appealSchema, success: 201 });
registerRoute("get", "/api/v1/notifications", "List notifications", { query: notificationListQuerySchema });
registerRoute("patch", "/api/v1/notifications/{id}", "Mark a notification as read");

registerRoute("get", "/api/v1/admin/users", "Search users", { query: adminUserListQuerySchema });
registerRoute("post", "/api/v1/admin/users/role", "Change a user's role", { body: roleChangeSchema });
registerRoute("get", "/api/v1/admin/stats", "Get platform statistics");
registerRoute("get", "/api/v1/admin/audit-logs", "List audit records", { query: auditListQuerySchema });
registerRoute("post", "/api/v1/cron/expire-bookings", "Expire unanswered bookings");

const generator = new OpenApiGeneratorV3(registry.definitions);
export const openApiDocument = generator.generateDocument({
  openapi: "3.0.3",
  info: {
    title: "PEC Connect API",
    version: "1.0.0",
    description: "Private verified networking API for PEC students and alumni.",
  },
  servers: [{ url: "/" }],
});
