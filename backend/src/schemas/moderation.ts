import { z } from "zod";

export const reportCreateSchema = z.object({
  target_type: z.enum(["user", "post", "comment", "referral", "profile", "community_message", "dm_message"]),
  target_id: z.string().uuid(),
  reason: z.enum(["spam", "harassment", "fake_profile", "inappropriate", "scam", "other"]),
  details: z.string().trim().max(5000).default(""),
}).strict();

export const moderationActionSchema = z.object({
  target_type: z.enum(["user", "profile", "post", "comment", "referral", "community_message", "dm_message"]),
  target_id: z.string().uuid(),
  action: z.enum(["hide", "restore", "warn", "suspend", "ban", "unban", "revoke_verification"]),
  reason: z.string().trim().min(3).max(1000),
  expires_at: z.iso.datetime().optional(),
}).strict();

export const reportListQuerySchema = z.object({
  status: z.enum(["open", "reviewing", "resolved", "dismissed"]).default("open"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime().optional(),
}).strict();

export const reportDecisionSchema = z.object({
  report_id: z.string().uuid(),
  status: z.enum(["reviewing", "resolved", "dismissed"]),
  resolution_note: z.string().trim().max(2000).default(""),
}).strict();

export const appealSchema = z.object({
  moderation_action_id: z.string().uuid(),
  reason: z.string().trim().min(10).max(3000),
}).strict();

export const notificationListQuerySchema = z.object({
  unread: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime().optional(),
}).strict();

export const notificationReadSchema = z.object({ read: z.literal(true) }).strict();
