import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { blockCreateSchema } from "@/schemas/chat";
import { fallbackMemberProfile, hydrateMemberProfiles } from "@/services/chat";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase
    .from("user_blocks")
    .select("blocked_id,created_at")
    .eq("blocker_id", user.id)
    .order("created_at", { ascending: false });
  const rows = assertSupabase(result) ?? [];
  const profiles = await hydrateMemberProfiles(supabase, user.id, rows.map((r) => r.blocked_id));

  return Response.json({
    items: rows.map((row) => ({
      user_id: row.blocked_id,
      created_at: row.created_at,
      profile: profiles.get(row.blocked_id) ?? fallbackMemberProfile(row.blocked_id),
    })),
  });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `block-user:${user.id}`);
  const { user_id: targetId } = await parseJson(request, blockCreateSchema);
  if (targetId === user.id) {
    throw new ApiError(400, "CANNOT_BLOCK_SELF", "You cannot block yourself");
  }

  const result = await supabase
    .from("user_blocks")
    .insert({ blocker_id: user.id, blocked_id: targetId })
    .select("blocker_id,blocked_id,created_at")
    .single();
  if (result.error?.code === "23505") {
    const existing = await supabase
      .from("user_blocks")
      .select("blocker_id,blocked_id,created_at")
      .eq("blocker_id", user.id)
      .eq("blocked_id", targetId)
      .single();
    return Response.json(assertSupabase(existing), { status: 200 });
  }
  const block = assertSupabase(result);
  return Response.json(block, { status: 201 });
});
