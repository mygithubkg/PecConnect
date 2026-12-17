import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseUuidSegment } from "@/services/chat";

export const DELETE = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `unblock-user:${user.id}`);
  const targetId = parseUuidSegment(request, -1, "User ID");

  const result = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_id", targetId)
    .select("blocked_id");
  const deleted = assertSupabase(result);
  if (!deleted?.length) {
    throw new ApiError(404, "BLOCK_NOT_FOUND", "Block record not found");
  }
  return new Response(null, { status: 204 });
});
