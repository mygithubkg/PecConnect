import { OpenAPIRegistry, OpenApiGeneratorV3, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { adminUserListQuerySchema, auditListQuerySchema, roleChangeSchema } from "@/schemas/admin";
import { bookingCreateSchema, bookingTransitionSchema } from "@/schemas/booking";
import { communityCreateSchema, communityMembersQuerySchema, communityUpdateSchema } from "@/schemas/community";
import { introductionFeedQuerySchema } from "@/schemas/introduction";
import { introductionSchema, onboardingCompleteSchema } from "@/schemas/me";
import { memberListQuerySchema } from "@/schemas/members";
import { mentorAvailabilityQuerySchema, mentorProfileSchema, reviewSchema, availabilitySlotSchema, weeklyRuleSchema } from "@/schemas/mentor";
import { notificationListQuerySchema, reportCreateSchema, reportDecisionSchema, reportListQuerySchema, moderationActionSchema, appealSchema } from "@/schemas/moderation";
import { acceptAnswerSchema, commentCreateSchema, postCreateSchema, postListQuerySchema, postUpdateSchema } from "@/schemas/post";
import { profileUpdateSchema, consentSchema, privacySchema } from "@/schemas/profile";
import { applicationDecisionSchema, referralApplicationSchema, referralCreateSchema, referralListQuerySchema, referralUpdateSchema } from "@/schemas/referral";
import { otpSendSchema, otpVerifySchema, verificationDecisionSchema, verificationListQuerySchema, verificationRequestSchema } from "@/schemas/verification";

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
  options: { body?: z.ZodType; query?: z.ZodObject<z.ZodRawShape>; public?: boolean; success?: number } = {},
) {
  const params = pathParamSchema(path);
  const request = params || options.body || options.query
    ? {
        ...(params ? { params } : {}),
        ...(options.query ? { query: options.query } : {}),
        ...(options.body ? { body: { content: { "application/json": { schema: options.body } } } } : {}),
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
registerRoute("get", "/api/v1/communities", "List communities");
registerRoute("post", "/api/v1/communities", "Create a community", { body: communityCreateSchema, success: 201 });
registerRoute("post", "/api/v1/communities/{id}/membership", "Join a community", { success: 201 });
registerRoute("delete", "/api/v1/communities/{id}/membership", "Leave a community");
registerRoute("get", "/api/v1/communities/{id}/members", "List community members", { query: communityMembersQuerySchema });
registerRoute("patch", "/api/v1/communities/{id}", "Update or archive a community", { body: communityUpdateSchema });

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
