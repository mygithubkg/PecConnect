import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

const pageFields = {
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime({ offset: true }).optional(),
};

const tagsSchema = z.array(z.string().trim().min(1).max(40)).max(12).default([]);

export const experienceCreateSchema = z.object({
  category: z.enum(["placement", "interview"]),
  company: z.string().trim().min(1).max(160),
  role_title: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(180),
  body: z.string().trim().min(20).max(12000),
  tags: tagsSchema,
  is_anonymous: z.boolean().default(false),
}).strict();

export const experienceUpdateSchema = experienceCreateSchema.partial().strict()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });

export const experienceListQuerySchema = z.object({
  category: z.enum(["placement", "interview"]).optional(),
  company: z.string().trim().max(160).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(["new", "helpful"]).default("new"),
  ...pageFields,
}).strict();

export const startupCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  tagline: z.string().trim().min(1).max(200),
  description: z.string().trim().min(20).max(5000),
  industry: z.string().trim().min(1).max(100),
  stage: z.enum(["idea", "pre_seed", "seed", "series_a", "growth", "bootstrapped"]),
  location: z.string().trim().max(120).nullable().optional(),
  website: z.string().url().max(1000).refine((url) => url.startsWith("https://"), "Website must use HTTPS").nullable().optional(),
  looking_for: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  is_listed: z.boolean().default(true),
}).strict();

export const startupUpdateSchema = startupCreateSchema.partial().strict()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });

export const startupListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  industry: z.string().trim().max(100).optional(),
  stage: z.enum(["idea", "pre_seed", "seed", "series_a", "growth", "bootstrapped"]).optional(),
  ...pageFields,
}).strict();

const eventFields = {
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(10000),
  starts_at: z.string().datetime({ offset: true }),
  ends_at: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(80),
  location: z.string().trim().max(200).nullable().optional(),
  meeting_url: z.string().url().max(1000).refine((url) => url.startsWith("https://"), "Meeting link must use HTTPS").nullable().optional(),
  capacity: z.number().int().min(1).max(10000).nullable().optional(),
};

export const eventCreateSchema = z.object(eventFields).strict().refine((value) => Date.parse(value.ends_at) > Date.parse(value.starts_at), {
  path: ["ends_at"],
  message: "Event end must be after its start",
});

export const eventUpdateSchema = z.object(eventFields).partial().extend({
  status: z.enum(["published", "cancelled"]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });

export const eventListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  cursor: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
}).strict();

export const eventRsvpSchema = z.object({
  status: z.enum(["going", "interested", "cancelled"]),
}).strict();

export const resumeReviewCreateSchema = z.object({
  resume_path: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,200}$/i),
  request_message: z.string().trim().max(3000).default(""),
}).strict();

export const resumeUploadSchema = z.object({
  resume: z.string().openapi({ type: "string", format: "binary" }),
}).strict();

export const resumeReviewListQuerySchema = z.object({
  view: z.enum(["mine", "open"]).default("mine"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime({ offset: true }).optional(),
}).strict();

export const resumeReviewCompleteSchema = z.object({
  feedback: z.string().trim().min(20).max(5000),
}).strict();

export const leaderboardQuerySchema = z.object({
  period: z.enum(["all_time", "this_month"]).default("all_time"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
}).strict();
