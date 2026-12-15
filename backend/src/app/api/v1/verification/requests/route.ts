import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { verificationRequestSchema } from "@/schemas/verification";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("verification_requests")
    .select("id,full_name,degree,branch,admission_year,graduation_year,status,decision_reason,created_at,updated_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `verification:${user.id}`);
  await enforceRateLimit("write", `verification:ip:${requestAddress(request)}`);
  const input = await parseJson(request, verificationRequestSchema);
  if (input.proof_path && !input.proof_path.startsWith(`${user.id}/`)) {
    throw new ApiError(400, "INVALID_PROOF_PATH", "Proof must be uploaded to your own private folder");
  }
  const result = await supabase.from("verification_requests")
    .insert({ ...input, user_id: user.id })
    .select("id,full_name,degree,branch,admission_year,graduation_year,status,created_at")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "REQUEST_PENDING", "A verification request is already pending");
  return Response.json(assertSupabase(result), { status: 201 });
});
