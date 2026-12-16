import { invalidateAuthCache, withRole } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { moderationActionSchema } from "@/schemas/moderation";

export const POST = withRole(["moderator", "admin"], async (request, { user }) => {
  const input = await parseJson(request, moderationActionSchema);
  const result = await createAdminClient().rpc("apply_moderation_action", {
    p_actor_id: user.id,
    p_target_type: input.target_type,
    p_target_id: input.target_id,
    p_action: input.action,
    p_reason: input.reason,
    p_expires_at: input.expires_at ?? null,
  });
  if (result.error) {
    const message = result.error.message;
    if (message.includes("Administrator role required")) throw new ApiError(403, "ADMIN_REQUIRED", "An administrator must perform this action");
    if (message.includes("Moderator role required")) throw new ApiError(403, "FORBIDDEN", "Moderator permission is required");
    if (message.includes("Target not found")) throw new ApiError(404, "TARGET_NOT_FOUND", "Target not found");
    if (message.includes("Action is not valid")) throw new ApiError(400, "INVALID_MODERATION_ACTION", "This action is not valid for the target type");
    throw new ApiError(409, "MODERATION_ACTION_FAILED", "Unable to apply this moderation action");
  }
  const data = assertSupabase(result);
  if (input.target_type === "user") invalidateAuthCache(input.target_id);
  return Response.json(data, { status: 201 });
});
