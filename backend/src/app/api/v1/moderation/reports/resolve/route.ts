import { withRole } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { writeAuditLog } from "@/lib/audit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { reportDecisionSchema } from "@/schemas/moderation";

export const POST = withRole(["moderator", "admin"], async (request, { user }) => {
  const input = await parseJson(request, reportDecisionSchema);
  const admin = createAdminClient();
  const result = await admin.from("reports")
    .update({
      status: input.status,
      resolved_by: input.status === "reviewing" ? null : user.id,
      resolution_note: input.resolution_note || null,
    })
    .eq("id", input.report_id)
    .in("status", ["open", "reviewing"])
    .select("id,status,resolved_by,resolution_note,updated_at")
    .maybeSingle();
  const report = assertSupabase(result);
  if (!report) throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found");
  await writeAuditLog(admin, {
    actorId: user.id,
    action: `report.${input.status}`,
    entity: "report",
    entityId: report.id,
    metadata: { resolution_note: input.resolution_note },
  });
  return Response.json(report);
});
