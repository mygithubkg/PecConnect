import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { reportCreateSchema } from "@/schemas/moderation";
import { isNewAccount } from "@/services/content-filter";

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  await enforceRateLimit("report", `user:${user.id}`);
  await enforceRateLimit("report", `ip:${requestAddress(request)}`);
  if (isNewAccount(profile.created_at)) {
    await enforceRateLimit("write_new", `report:user:${user.id}`);
    await enforceRateLimit("write_new", `report:ip:${requestAddress(request)}`);
  }
  const input = await parseJson(request, reportCreateSchema);
  const result = await supabase.from("reports")
    .insert({ ...input, reporter_id: user.id })
    .select("id,target_type,reason,status,created_at")
    .single();
  return Response.json(assertSupabase(result), { status: 201 });
});
