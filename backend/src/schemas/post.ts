import { z } from "zod";

export const postCreateSchema = z.object({
  community_id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20000),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  is_anonymous: z.boolean().default(false),
}).strict();

export const postListQuerySchema = z.object({
  community_id: z.string().uuid().optional(),
  q: z.string().trim().min(1).max(120).optional(),
  sort: z.enum(["new", "top", "unanswered"]).default("new"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime().optional(),
}).strict();

export const commentCreateSchema = z.object({
  body: z.string().trim().min(1).max(10000),
  parent_id: z.string().uuid().optional(),
}).strict();

export const postUpdateSchema = postCreateSchema.omit({ community_id: true }).partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one post field must be provided" },
);

export const acceptAnswerSchema = z.object({ comment_id: z.string().uuid() }).strict();
