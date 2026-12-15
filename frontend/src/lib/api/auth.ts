"use client";

import { z } from "zod";
import { apiClient, apiFetch } from "@/lib/api/client";
import {
  consentListSchema,
  profileSchema,
  privacySettingsSchema,
  verificationRequestSchema,
} from "@/lib/api/models";
import type { paths } from "@/lib/api/generated";

type MePatchOperation = NonNullable<paths["/api/v1/me"]["patch"]>;
export type ProfilePatchInput = NonNullable<
  MePatchOperation["requestBody"]
>["content"]["application/json"];

const messageSchema = z.object({ message: z.string() }).passthrough();
const verifiedSchema = z.object({
  is_verified: z.literal(true),
  verification_method: z.string(),
}).passthrough();
const onboardingSchema = z.object({ onboarding_completed: z.literal(true) }).passthrough();
const bioSchema = z.object({ bio: z.string().nullable() }).passthrough();
const verificationListSchema = z.object({ items: z.array(verificationRequestSchema) }).passthrough();

export async function getMyProfile() {
  return apiFetch(() => apiClient.GET("/api/v1/me"), profileSchema);
}

export async function getMyConsents() {
  return apiFetch(() => apiClient.GET("/api/v1/me/consents"), consentListSchema);
}

export async function acceptConsent(documentType: "terms" | "privacy", version: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/me/consents", { body: { document_type: documentType, version } }),
    consentListSchema,
  );
}

export async function updateMyProfile(input: ProfilePatchInput) {
  return apiFetch(() => apiClient.PATCH("/api/v1/me", { body: input }), profileSchema);
}

export async function saveIntroduction(introduction: string) {
  return apiFetch(() => apiClient.PUT("/api/v1/me/introduction", { body: { introduction } }), bioSchema);
}

export async function clearIntroduction() {
  return apiFetch(() => apiClient.PATCH("/api/v1/me", { body: { bio: null } }), profileSchema);
}

export async function completeOnboarding() {
  return apiFetch(
    () => apiClient.POST("/api/v1/me/onboarding/complete", { body: {} }),
    onboardingSchema,
  );
}

export async function exportMyData() {
  return apiFetch(() => apiClient.GET("/api/v1/me/export"), z.unknown());
}

export async function deleteMyAccount() {
  return apiFetch(() => apiClient.DELETE("/api/v1/me"), z.undefined());
}

export async function sendVerificationCode(email: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/verification/otp/send", { body: { email } }),
    messageSchema,
  );
}

export async function verifyEmailCode(email: string, code: string) {
  return apiFetch(
    () => apiClient.POST("/api/v1/verification/otp/verify", { body: { email, code } }),
    verifiedSchema,
  );
}

export async function getVerificationRequests() {
  return apiFetch(() => apiClient.GET("/api/v1/verification/requests"), verificationListSchema);
}

export async function submitVerificationRequest(input: {
  full_name: string;
  roll_number: string;
  degree: string;
  branch: string;
  admission_year: number;
  graduation_year: number;
}) {
  return apiFetch(
    () => apiClient.POST("/api/v1/verification/requests", { body: input }),
    verificationRequestSchema,
  );
}

export async function getPrivacySettings() {
  return apiFetch(() => apiClient.GET("/api/v1/me/privacy"), privacySettingsSchema);
}

export async function updatePrivacySettings(input: z.infer<typeof privacySettingsSchema>) {
  return apiFetch(() => apiClient.PUT("/api/v1/me/privacy", { body: input }), privacySettingsSchema);
}

export async function acceptBothConsents(termsVersion: string, privacyVersion: string) {
  const terms = await acceptConsent("terms", termsVersion);
  const privacy = await acceptConsent("privacy", privacyVersion);
  return { terms, privacy };
}

