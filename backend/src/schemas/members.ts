import { z } from "zod";

const queryBoolean = z.enum(["true", "false"]).transform((value) => value === "true").optional();

export const memberListQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  member_type: z.enum(["student", "alumni"]).optional(),
  alumni_category: z.enum(["recent_alumni", "established_alumni", "entrepreneur"]).optional(),
  branch: z.string().trim().max(100).optional(),
  graduation_year: z.coerce.number().int().min(1950).max(2100).optional(),
  company: z.string().trim().max(160).optional(),
  industry: z.string().trim().max(100).optional(),
  skill: z.string().trim().max(60).optional(),
  open_to_mentoring: queryBoolean,
  open_to_referrals: queryBoolean,
  open_to_chat: queryBoolean,
  exclude_self: queryBoolean,
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().uuid().optional(),
}).strict();

export const memberIdSchema = z.string().uuid();
export const memberIdentifierSchema = z.string().trim().min(1).max(160);
