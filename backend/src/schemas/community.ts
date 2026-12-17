import { z } from "zod";

const queryBoolean = z.enum(["true", "false"]).transform((value) => value === "true");

export const communityCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  description: z.string().trim().max(2000).default(""),
  type: z.enum(["general", "branch", "batch", "placements", "startups", "custom"]),
  visibility: z.enum(["verified_members", "private"]).default("verified_members"),
}).strict();

export const communityUpdateSchema = communityCreateSchema.partial().extend({
  is_archived: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one community field must be provided",
});

export const communitiesListQuerySchema = z.object({
  include_archived: queryBoolean.optional(),
}).strict();

export const communityIdSchema = z.string().uuid();

export const communityMembersQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().uuid().optional(),
}).strict();
