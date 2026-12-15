import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { appealSchema } from "@/schemas/moderation";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("moderation_appeals")
    .select("id,moderation_action_id,reason,status,decision_note,created_at,resolved_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  const input = await parseJson(request, appealSchema);
  const result = await supabase.from("moderation_appeals")
    .insert({ ...input, user_id: user.id })
    .select("id,moderation_action_id,reason,status,created_at")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "APPEAL_ALREADY_EXISTS", "An appeal for this action already exists");
  return Response.json(assertSupabase(result), { status: 201 });
});
