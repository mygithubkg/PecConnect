import { isIP } from "node:net";
import { invalidateAuthCache, withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { writeAuditLog } from "@/lib/audit";
import { parseJson } from "@/lib/schemas";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase";
import { getDirectorySlugIndex, toBaseUsername } from "@/lib/username";
import { profileUpdateSchema } from "@/schemas/profile";
import { isNewAccount } from "@/services/content-filter";
import type { z } from "zod";

const profileFields =
  "id,full_name,avatar_url,headline,bio,member_type,alumni_category,branch,degree,admission_year,graduation_year,current_year,current_company,current_role,industry,city,country,skills,interests,linkedin_url,is_verified,verification_method,verified_at,role,status,onboarding_completed,last_seen_at,reputation_points,created_at,updated_at";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const payload = await appCache.getOrSet(`me:${user.id}`, 30_000, async () => {
    const result = await supabase.from("profiles").select(profileFields).eq("id", user.id).single();
    const row = assertSupabase(result);
    if (!row) return row;
    let username = toBaseUsername(row.full_name) || row.id;
    if (row.is_verified && row.status === "active") {
      try {
        const index = await getDirectorySlugIndex(supabase, user.id);
        username = index.idToUsername.get(row.id) || username;
      } catch {
        // Fallback to base slug if directory index is unavailable
      }
    }
    return { ...row, username };
  });
  return Response.json(payload);
});

export const PATCH = withAuth(async (request, { supabase, user, profile }) => {
  const rateGroup = isNewAccount(profile.created_at) ? "write_new" : "write";
  await enforceRateLimit(rateGroup, `profile:user:${user.id}`);
  await enforceRateLimit(rateGroup, `profile:ip:${requestAddress(request)}`);
  const input = await parseJson(request, profileUpdateSchema);
  const profileUpdate: z.infer<typeof profileUpdateSchema> = { ...input };
  if (input.member_type === "student") profileUpdate.graduation_year = null;
  if (input.member_type === "alumni" && !input.graduation_year) {
    throw new ApiError(400, "GRADUATION_YEAR_REQUIRED", "Graduation year is required for alumni profiles");
  }

  const result = await supabase
    .from("profiles")
    .update(profileUpdate)
    .eq("id", user.id)
    .select(profileFields)
    .single();
  const updatedProfile = assertSupabase(result);
  invalidateAuthCache(user.id);
  appCache.invalidatePrefix("home:");
  appCache.invalidatePrefix("introductions:");
  appCache.invalidatePrefix("member:");
  appCache.invalidatePrefix("members:");
  const username = toBaseUsername(updatedProfile?.full_name) || user.id;
  return Response.json({ ...updatedProfile, username });
});

export const DELETE = withAuth(async (request, { user }) => {
  const admin = createAdminClient();
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  await writeAuditLog(admin, {
    actorId: user.id,
    action: "account.deletion_requested",
    entity: "profile",
    entityId: user.id,
    ip: forwardedIp && isIP(forwardedIp) ? forwardedIp : null,
  });
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw new ApiError(500, "ACCOUNT_DELETION_FAILED", "Unable to delete the account");
  invalidateAuthCache(user.id);
  return new Response(null, { status: 204 });
});
