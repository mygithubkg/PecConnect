import { isIP } from "node:net";
import { invalidateAuthCache, withRole } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { roleChangeSchema } from "@/schemas/admin";

export const POST = withRole(["admin"], async (request, { user }) => {
  const input = await parseJson(request, roleChangeSchema);
  const ip = requestAddress(request);
  const result = await createAdminClient().rpc("change_user_role", {
    p_actor_id: user.id,
    p_target_id: input.user_id,
    p_role: input.role,
    p_ip: isIP(ip) ? ip : null,
  });
  if (result.error) {
    if (result.error.message.includes("User not found")) throw new ApiError(404, "USER_NOT_FOUND", "User not found");
    throw new ApiError(403, "ROLE_CHANGE_FAILED", "Unable to change the user's role");
  }
  invalidateAuthCache(input.user_id);
  return Response.json({ user_id: input.user_id, role: input.role });
});
