import { isIP } from "node:net";
import { invalidateAuthCache, withRole } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { requestAddress } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { verificationDecisionSchema, verificationListQuerySchema } from "@/schemas/verification";

export const GET = withRole(["admin"], async (request) => {
  const { status, limit, cursor } = parseQuery(request, verificationListQuerySchema);
  const admin = createAdminClient();
  let query = admin.from("verification_requests")
    .select("id,user_id,full_name,roll_number,degree,branch,admission_year,graduation_year,proof_path,status,created_at")
    .eq("status", status)
    .order("created_at", { ascending: true })
    .limit(limit + 1);
  if (cursor) query = query.gt("created_at", cursor);
  const result = assertSupabase(await query);
  if (!result) throw new ApiError(500, "VERIFICATION_LIST_FAILED", "Unable to load verification requests");
  const hasMore = result.length > limit;
  const items = result.slice(0, limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null });
}, { querySchema: verificationListQuerySchema });

export const POST = withRole(["admin"], async (request, { user }) => {
  const input = await parseJson(request, verificationDecisionSchema);
  const admin = createAdminClient();
  const ip = requestAddress(request);
  const ipValue = isIP(ip) ? ip : null;
  const result = await admin.rpc("review_verification_request", {
    p_request_id: input.request_id,
    p_actor_id: user.id,
    p_action: input.action,
    p_reason: input.reason,
    p_ip: ipValue,
  });
  if (result.error) {
    if (result.error.message.includes("Pending verification request not found")) {
      throw new ApiError(404, "REQUEST_NOT_FOUND", "Pending verification request not found");
    }
    throw new ApiError(500, "VERIFICATION_REVIEW_FAILED", "Unable to record the verification decision");
  }
  invalidateAuthCache();
  return Response.json({ status: input.action });
});
