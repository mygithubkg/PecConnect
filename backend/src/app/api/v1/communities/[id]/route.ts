import { withRole } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { writeAuditLog } from "@/lib/audit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { communityUpdateSchema } from "@/schemas/community";
import { z } from "zod";

export const PATCH = withRole(["moderator", "admin"], async (request, { user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const input = await parseJson(request, communityUpdateSchema);
  const admin = createAdminClient();
  const result = await admin.from("communities")
    .update(input)
    .eq("id", id)
    .select("id,name,slug,description,type,visibility,is_archived,updated_at")
    .maybeSingle();
  const community = assertSupabase(result);
  if (!community) throw new ApiError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  await writeAuditLog(admin, {
    actorId: user.id,
    action: "community.updated",
    entity: "community",
    entityId: id,
    metadata: input,
  });
  return Response.json(community);
});
