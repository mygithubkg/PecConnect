import { z } from "zod";

export const adminUserListQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  role: z.enum(["member", "moderator", "admin"]).optional(),
  status: z.enum(["active", "suspended", "banned"]).optional(),
  member_type: z.enum(["student", "alumni"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().uuid().optional(),
}).strict();

export const roleChangeSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["member", "moderator", "admin"]),
}).strict();

export const auditListQuerySchema = z.object({
  entity: z.string().trim().max(80).optional(),
  action: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().datetime().optional(),
}).strict();
