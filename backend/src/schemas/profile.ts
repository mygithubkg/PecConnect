import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  avatar_url: z.string().trim().max(500).refine(
    (value) => value.startsWith("/avatars/") || /^https?:\/\/.+/.test(value),
    "Enter a valid avatar path or URL",
  ).nullable().optional(),
  headline: z.string().trim().max(180).nullable().optional(),
  bio: z.string().trim().max(2000).nullable().optional(),
  member_type: z.enum(["student", "alumni"]).optional(),
  branch: z.string().trim().max(100).nullable().optional(),
  degree: z.string().trim().max(100).nullable().optional(),
  admission_year: z.number().int().min(1950).max(2100).nullable().optional(),
  graduation_year: z.number().int().min(1950).max(2100).nullable().optional(),
  current_year: z.number().int().min(1).max(8).nullable().optional(),
  current_company: z.string().trim().max(160).nullable().optional(),
  current_role: z.string().trim().max(160).nullable().optional(),
  industry: z.string().trim().max(100).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  interests: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  linkedin_url: z.string().url().max(500).nullable().optional(),
}).strict();

export const consentSchema = z.object({
  document_type: z.enum(["terms", "privacy"]),
  version: z.string().min(1).max(32),
}).strict();

export const privacySchema = z.object({
  email_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  phone_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  linkedin_url_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  company_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  roll_number_visibility: z.literal("only_me"),
  city_visibility: z.enum(["only_me", "verified_members", "public_to_verified"]),
  profile_discoverable: z.boolean(),
  open_to_mentoring: z.boolean(),
  open_to_referrals: z.boolean(),
  open_to_chat: z.boolean(),
  allow_direct_messages: z.boolean().optional(),
  max_active_mentees: z.number().int().min(0).max(50),
  max_chat_requests_per_week: z.number().int().min(0).max(50),
  email_notifications: z.boolean(),
  push_notifications: z.boolean(),
}).strict();
