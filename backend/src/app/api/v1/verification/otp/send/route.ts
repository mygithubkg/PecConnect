import { createHmac, randomInt } from "node:crypto";
import { withAuth } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { ApiError, assertSupabase, errorResponse } from "@/lib/errors";
import { emailProvider } from "@/lib/email";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { otpSendSchema } from "@/schemas/verification";

export const POST = withAuth(async (request, { user, requestId }) => {
  try {
    const { email } = await parseJson(request, otpSendSchema);
    const env = getEnv();
    const domain = email.split("@")[1];
    const allowedDomains = env.PEC_EMAIL_DOMAINS.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    if (!domain || !allowedDomains.includes(domain)) {
      throw new ApiError(400, "PEC_EMAIL_REQUIRED", "Use an email address from an approved PEC domain");
    }

    await enforceRateLimit("otp", `user:${user.id}`);
    await enforceRateLimit("otp", `ip:${requestAddress(request)}`);

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeHash = createHmac("sha256", env.SUPABASE_SERVICE_ROLE_KEY).update(`${user.id}:${email}:${code}`).digest("hex");
    const admin = createAdminClient();
    const insertResult = await admin.from("email_otps").insert({
      user_id: user.id,
      email,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    assertSupabase(insertResult);

    await emailProvider.send({
      to: email,
      subject: "Your PEC Connect verification code",
      text: `Your verification code is ${code}. It expires in 10 minutes.`,
    });
    return Response.json({ message: "Verification code sent" }, { status: 202 });
  } catch (error) {
    return errorResponse(error, requestId);
  }
});
