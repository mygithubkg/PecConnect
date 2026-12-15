import { withRole } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { z } from "zod";

const requestSchema = z.object({ request_id: z.string().uuid() }).strict();

export const POST = withRole(["admin"], async (request) => {
  const input = await parseJson(request, requestSchema);
  const admin = createAdminClient();
  const result = await admin.from("verification_requests")
    .select("proof_path")
    .eq("id", input.request_id)
    .maybeSingle();
  const verificationRequest = assertSupabase(result);
  if (!verificationRequest?.proof_path) throw new ApiError(404, "PROOF_NOT_FOUND", "Verification proof not found");
  const signedUrl = await admin.storage.from("verification-proofs")
    .createSignedUrl(verificationRequest.proof_path, 60);
  if (signedUrl.error) throw new ApiError(500, "PROOF_URL_FAILED", "Unable to create the proof link");
  return Response.json({ signed_url: signedUrl.data.signedUrl, expires_in: 60 });
});
