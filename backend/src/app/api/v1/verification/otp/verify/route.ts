import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { invalidateAuthCache, withAuth } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { ApiError, assertSupabase, errorResponse } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { otpVerifySchema } from "@/schemas/verification";

export const POST = withAuth(async (request, { user, requestId }) => {
  try {
    const { email, code } = await parseJson(request, otpVerifySchema);
    await enforceRateLimit("otp", `verify:user:${user.id}`);
    await enforceRateLimit("otp", `verify:ip:${requestAddress(request)}`);

    const env = getEnv();
    const allowedDomains = env.PEC_EMAIL_DOMAINS.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    if (!allowedDomains.includes(email.split("@")[1] ?? "")) {
      throw new ApiError(400, "PEC_EMAIL_REQUIRED", "Use an email address from an approved PEC domain");
    }
    const expectedHash = createHmac("sha256", env.SUPABASE_SERVICE_ROLE_KEY)
      .update(`${user.id}:${email}:${code}`)
      .digest("hex");
    const admin = createAdminClient();
    const consumed = assertSupabase(await admin.rpc("consume_email_otp", {
      p_user_id: user.id,
      p_email: email,
      p_code_hash: expectedHash,
    }));
    if (!consumed) throw new ApiError(400, "OTP_INVALID", "The code is invalid, expired, or has exceeded the attempt limit");

    const ip = requestAddress(request);
    const ipValue = isIP(ip) ? ip : null;
    assertSupabase(await admin.rpc("verify_profile_with_otp", {
      p_user_id: user.id,
      p_email: email,
      p_ip: ipValue,
    }));
    invalidateAuthCache(user.id);
    return Response.json({ is_verified: true, verification_method: "pec_email" });
  } catch (error) {
    return errorResponse(error, requestId);
  }
});
