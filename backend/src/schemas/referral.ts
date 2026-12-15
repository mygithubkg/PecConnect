import { z } from "zod";

const referralBase = {
  company: z.string().trim().min(1).max(160),
  role_title: z.string().trim().min(1).max(160),
  location: z.string().trim().max(120).nullable().optional(),
  work_mode: z.string().trim().max(40).nullable().optional(),
  job_type: z.enum(["full_time", "internship"]),
  description: z.string().trim().min(1).max(10000),
  eligibility: z.record(z.string(), z.unknown()).default({}),
  apply_method: z.enum(["in_platform", "external_link", "email"]),
  external_url: z.string().url().max(1000).nullable().optional(),
  deadline: z.iso.date().nullable().optional(),
  slots_available: z.number().int().min(0).nullable().optional(),
};

export const referralCreateSchema = z.object(referralBase).strict().refine(
  (value) => value.apply_method !== "external_link" || Boolean(value.external_url),
  { path: ["external_url"], message: "An external URL is required for external applications" },
);
export const referralUpdateSchema = z.object(referralBase).partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one referral field must be provided" },
);

export const referralListQuerySchema = z.object({
  company: z.string().trim().max(160).optional(),
  location: z.string().trim().max(120).optional(),
  job_type: z.enum(["full_time", "internship"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime().optional(),
}).strict();

export const referralApplicationSchema = z.object({
  note: z.string().trim().max(3000).default(""),
  resume_path: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,200}$/i).optional(),
}).strict();

export const applicationDecisionSchema = z.object({
  status: z.enum(["shortlisted", "referred", "rejected"]),
}).strict();
