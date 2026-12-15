import { z } from "zod";

export const otpSendSchema = z.object({
  email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()),
}).strict();

export const otpVerifySchema = z.object({
  email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()),
  code: z.string().regex(/^\d{6}$/),
}).strict();

export const verificationRequestSchema = z.object({
  full_name: z.string().trim().min(1).max(120),
  roll_number: z.string().trim().min(2).max(40),
  degree: z.string().trim().min(1).max(100),
  branch: z.string().trim().min(1).max(100),
  admission_year: z.number().int().min(1950).max(2100),
  graduation_year: z.number().int().min(1950).max(2100),
  proof_path: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,200}$/i).optional(),
}).strict().refine((value) => value.graduation_year >= value.admission_year, {
  path: ["graduation_year"],
  message: "Graduation year must not precede admission year",
});

export const verificationDecisionSchema = z.object({
  request_id: z.string().uuid(),
  action: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(1000).default(""),
}).strict().refine((value) => value.action !== "rejected" || value.reason.length > 0, {
  path: ["reason"],
  message: "A reason is required when rejecting a request",
});

export const verificationListQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().datetime().optional(),
}).strict();
