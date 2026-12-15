import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ZodType } from "zod";
import { isIP } from "node:net";
import { getEnv } from "@/lib/env";
import { ApiError, errorResponse } from "@/lib/errors";
import { validateQuery } from "@/lib/schemas";
import { createAdminClient, createUserClient } from "@/lib/supabase";

export type Profile = {
  id: string;
  full_name: string | null;
  role: "member" | "moderator" | "admin";
  status: "active" | "suspended" | "banned";
  is_verified: boolean;
  onboarding_completed: boolean;
  created_at: string;
};

export type AuthContext = {
  user: User;
  profile: Profile;
  supabase: SupabaseClient;
  requestId: string;
};

type AuthHandler = (request: Request, context: AuthContext) => Promise<Response>;
type AuthOptions = { querySchema?: ZodType };

const openToUnverified = (request: Request): boolean => {
  const path = new URL(request.url).pathname;
  return (
    (path === "/api/v1/me" && (request.method === "GET" || request.method === "PATCH")) ||
    path.startsWith("/api/v1/verification/") ||
    path === "/api/v1/verification" ||
    path.startsWith("/api/v1/me/consents")
  );
};

export function assertProfileAccess(profile: Profile, request: Request): void {
  if (profile.status !== "active") {
    const code = profile.status === "banned" ? "ACCOUNT_BANNED" : "ACCOUNT_SUSPENDED";
    throw new ApiError(403, code, "This account cannot access the platform");
  }
  if (!profile.is_verified && !openToUnverified(request)) {
    throw new ApiError(403, "NOT_VERIFIED", "Verify your PEC affiliation before using this feature");
  }
}

export function withAuth(handler: AuthHandler, options: AuthOptions = {}): (request: Request) => Promise<Response> {
  return async (request) => {
    const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
    try {
      validateQuery(request, options.querySchema);
      const authorization = request.headers.get("authorization");
      const match = authorization?.match(/^Bearer\s+(.+)$/i);
      if (!match) throw new ApiError(401, "UNAUTHENTICATED", "A valid bearer token is required");

      const supabase = createUserClient(match[1]);
      const { data: userResult, error: userError } = await supabase.auth.getUser(match[1]);
      if (userError || !userResult.user) throw new ApiError(401, "UNAUTHENTICATED", "The access token is invalid or expired");

      const { data: initialProfile, error: profileError } = await supabase
        .from("profiles")
        .select("id,full_name,role,status,is_verified,onboarding_completed,created_at")
        .eq("id", userResult.user.id)
        .maybeSingle();
      if (profileError) throw new ApiError(500, "PROFILE_LOOKUP_FAILED", "Unable to load the user profile");
      if (!initialProfile) throw new ApiError(403, "PROFILE_REQUIRED", "Complete profile setup before continuing");
      let profile = initialProfile;

      const email = userResult.user.email?.trim().toLowerCase();
      if (
        !profile.is_verified &&
        userResult.user.app_metadata?.provider === "google" &&
        userResult.user.email_confirmed_at &&
        email
      ) {
        const env = getEnv();
        const domain = email.split("@")[1];
        const allowedDomains = env.PEC_EMAIL_DOMAINS.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
        if (domain && allowedDomains.includes(domain)) {
          const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
          const ip = forwardedIp && isIP(forwardedIp) ? forwardedIp : null;
          const admin = createAdminClient();
          const verified = await admin.rpc("verify_profile_with_google", {
            p_user_id: userResult.user.id,
            p_email: email,
            p_ip: ip,
          });
          if (verified.error) throw new ApiError(500, "VERIFICATION_FAILED", "Unable to verify the PEC account");
          profile = { ...profile, is_verified: true };
        }
      }

      assertProfileAccess(profile as Profile, request);

      if (profile.is_verified && !openToUnverified(request)) {
        const env = getEnv();
        const { data: consents, error: consentError } = await supabase
          .from("consents")
          .select("document_type,version")
          .eq("user_id", userResult.user.id);
        if (consentError) throw new ApiError(500, "CONSENT_LOOKUP_FAILED", "Unable to verify required consent");
        const accepted = new Set((consents ?? []).map((consent) => `${consent.document_type}:${consent.version}`));
        if (!accepted.has(`terms:${env.TERMS_VERSION}`) || !accepted.has(`privacy:${env.PRIVACY_VERSION}`)) {
          throw new ApiError(403, "CONSENT_REQUIRED", "Accept the current terms and privacy notice to continue");
        }
      }

      return await handler(request, {
        user: userResult.user,
        profile: profile as Profile,
        supabase,
        requestId,
      });
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

export function withRole(roles: Array<Profile["role"]>, handler: AuthHandler, options: AuthOptions = {}): (request: Request) => Promise<Response> {
  return withAuth(async (request, context) => {
    if (!roles.includes(context.profile.role)) {
      throw new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action");
    }
    return handler(request, context);
  }, options);
}
