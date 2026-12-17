import { withRole } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { writeAuditLog } from "@/lib/audit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { communityUpdateSchema } from "@/schemas/community";
import { parseUuidSegment } from "@/services/chat";

export const PATCH = withRole(["admin"], async (request, { user }) => {
  const id = parseUuidSegment(request, -1, "Community ID");
  const input = await parseJson(request, communityUpdateSchema);
  const admin = createAdminClient();
  const result = await admin
    .from("communities")
    .update(input)
    .eq("id", id)
    .select("id,name,slug,description,type,visibility,is_archived,updated_at")
    .maybeSingle();
  if (result.error?.code === "23505") {
    throw new ApiError(409, "SLUG_TAKEN", "That community slug is already in use");
  }
  const community = assertSupabase(result);
  if (!community) throw new ApiError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  await writeAuditLog(admin, {
    actorId: user.id,
    action: "community.updated",
    entity: "community",
    entityId: id,
    metadata: input,
  });
  appCache.invalidatePrefix("communities:");
  return Response.json(community);
});
