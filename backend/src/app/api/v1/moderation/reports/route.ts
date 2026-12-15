import { withRole } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { reportListQuerySchema } from "@/schemas/moderation";

export const GET = withRole(["moderator", "admin"], async (request) => {
  const { status, limit, cursor } = parseQuery(request, reportListQuerySchema);
  let query = createAdminClient().from("reports")
    .select("id,reporter_id,target_type,target_id,reason,details,status,resolved_by,resolution_note,created_at,updated_at")
    .eq("status", status)
    .order("created_at", { ascending: true })
    .limit(limit + 1);
  if (cursor) query = query.gt("created_at", cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null });
}, { querySchema: reportListQuerySchema });
