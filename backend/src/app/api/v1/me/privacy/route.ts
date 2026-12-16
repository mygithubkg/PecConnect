import { invalidateAuthCache, withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { privacySchema } from "@/schemas/profile";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("privacy_settings").select("*").eq("user_id", user.id).maybeSingle();
  const data = assertSupabase(result);
  invalidateAuthCache(user.id);
  return Response.json(data);
});

export const PUT = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `privacy:${user.id}`);
  const input = await parseJson(request, privacySchema);
  const result = await supabase.from("privacy_settings")
    .upsert({ user_id: user.id, ...input }, { onConflict: "user_id" })
    .select("*")
    .single();
  const data = assertSupabase(result);
  invalidateAuthCache(user.id);
  return Response.json(data);
});
