import { invalidateAuthCache, withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { introductionSchema } from "@/schemas/me";

export const PUT = withAuth(async (request, { supabase, user }) => {
  const { introduction } = await parseJson(request, introductionSchema);
  const result = await supabase.from("profiles")
    .update({ bio: introduction })
    .eq("id", user.id)
    .select("bio")
    .single();
  const data = assertSupabase(result);
  invalidateAuthCache(user.id);
  appCache.invalidatePrefix("home:");
  appCache.invalidatePrefix("introductions:");
  appCache.invalidatePrefix("member:");
  appCache.invalidatePrefix("members:");
  return Response.json(data);
});
