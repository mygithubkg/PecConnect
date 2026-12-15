import { z } from "zod";

export const mentorProfileSchema = z.object({
  topics: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  bio_for_mentoring: z.string().trim().max(3000).default(""),
  session_length_minutes: z.number().int().min(10).max(180).default(15),
  timezone: z.string().trim().min(1).max(80).default("Asia/Kolkata"),
  is_accepting_requests: z.boolean().default(true),
}).strict();

export const availabilitySlotSchema = z.object({
  starts_at: z.iso.datetime(),
  ends_at: z.iso.datetime(),
}).strict().refine((value) => Date.parse(value.ends_at) > Date.parse(value.starts_at), {
  path: ["ends_at"],
  message: "Slot end must be after its start",
}).refine((value) => Date.parse(value.starts_at) > Date.now(), {
  path: ["starts_at"],
  message: "Availability must be in the future",
});

export const weeklyRuleSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  starts_at: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  ends_at: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().trim().min(1).max(80).default("Asia/Kolkata"),
}).strict().refine((value) => value.ends_at > value.starts_at, {
  path: ["ends_at"],
  message: "Rule end must be after its start",
});

export const mentorIdSchema = z.string().uuid();
export const mentorAvailabilityQuerySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
}).strict().refine((value) => !value.from || !value.to || Date.parse(value.to) > Date.parse(value.from), {
  path: ["to"],
  message: "End date must be after start date",
});
export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(3000).default(""),
}).strict();
