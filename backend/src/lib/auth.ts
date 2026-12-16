import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ZodType } from "zod";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { appCache } from "@/lib/cache";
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

const AUTH_USER_TTL_MS = 30_000;
const AUTH_PROFILE_TTL_MS = 30_000;
const AUTH_CONSENTS_TTL_MS = 30_000;

function tokenCacheKey(token: string): string {
  return `auth:token:${createHash("sha256").update(token).digest("hex")}`;
}

function tokenRemainingMs(token: string): number {
  const parts = token.split(".");
  if (parts.length !== 3) return AUTH_USER_TTL_MS;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: number };
    if (typeof payload.exp === "number") {
      const remaining = payload.exp * 1000 - Date.now();
      return Math.max(0, Math.min(AUTH_USER_TTL_MS, remaining));
    }
  } catch {
    return AUTH_USER_TTL_MS;
  }
  return AUTH_USER_TTL_MS;
}

export function invalidateAuthCache(userId?: string): void {
  if (userId) {
    appCache.invalidate(`auth:profile:${userId}`);
    appCache.invalidatePrefix(`auth:consents:${userId}:`);
    appCache.invalidate(`me:${userId}`);
    appCache.invalidate(`consents:${userId}`);
    appCache.invalidate(`home:${userId}`);
    appCache.invalidatePrefix(`notifications:${userId}:`);
  } else {
    appCache.invalidatePrefix("auth:");
    appCache.invalidatePrefix("me:");
    appCache.invalidatePrefix("consents:");
    appCache.invalidatePrefix("home:");
    appCache.invalidatePrefix("notifications:");
  }
  appCache.invalidatePrefix("slug-index:");
  appCache.invalidatePrefix("members:");
  appCache.invalidatePrefix("member:");
  appCache.invalidatePrefix("introductions:");
}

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

      const token = match[1];
      const supabase = createUserClient(token);
      const userTtl = tokenRemainingMs(token);
      const user = await appCache.getOrSet(tokenCacheKey(token), userTtl, async () => {
        const { data: userResult, error: userError } = await supabase.auth.getUser(token);
        if (userError || !userResult.user) {
          throw new ApiError(401, "UNAUTHENTICATED", "The access token is invalid or expired");
        }
        return userResult.user;
      });

      let profile = await appCache.getOrSet(`auth:profile:${user.id}`, AUTH_PROFILE_TTL_MS, async () => {
        const { data: initialProfile, error: profileError } = await supabase
          .from("profiles")
          .select("id,full_name,role,status,is_verified,onboarding_completed,created_at")
          .eq("id", user.id)
          .maybeSingle();
        if (profileError) throw new ApiError(500, "PROFILE_LOOKUP_FAILED", "Unable to load the user profile");
        if (!initialProfile) throw new ApiError(403, "PROFILE_REQUIRED", "Complete profile setup before continuing");
        return initialProfile as Profile;
      });

      const email = user.email?.trim().toLowerCase();
      if (
        !profile.is_verified &&
        user.app_metadata?.provider === "google" &&
        user.email_confirmed_at &&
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
            p_user_id: user.id,
            p_email: email,
            p_ip: ip,
          });
          if (verified.error) throw new ApiError(500, "VERIFICATION_FAILED", "Unable to verify the PEC account");
          profile = { ...profile, is_verified: true };
          invalidateAuthCache(user.id);
        }
      }

      assertProfileAccess(profile, request);

      if (profile.is_verified && !openToUnverified(request)) {
        const env = getEnv();
        const hasCurrentConsents = await appCache.getOrSet(
          `auth:consents:${user.id}:${env.TERMS_VERSION}:${env.PRIVACY_VERSION}`,
          AUTH_CONSENTS_TTL_MS,
          async () => {
            const { data: consents, error: consentError } = await supabase
              .from("consents")
              .select("document_type,version")
              .eq("user_id", user.id);
            if (consentError) throw new ApiError(500, "CONSENT_LOOKUP_FAILED", "Unable to verify required consent");
            const accepted = new Set((consents ?? []).map((consent) => `${consent.document_type}:${consent.version}`));
            return accepted.has(`terms:${env.TERMS_VERSION}`) && accepted.has(`privacy:${env.PRIVACY_VERSION}`);
          },
        );
        if (!hasCurrentConsents) {
          throw new ApiError(403, "CONSENT_REQUIRED", "Accept the current terms and privacy notice to continue");
        }
      }

      return await handler(request, {
        user,
        profile,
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
