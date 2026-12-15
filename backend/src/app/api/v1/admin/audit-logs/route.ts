import { withRole } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { auditListQuerySchema } from "@/schemas/admin";

export const GET = withRole(["admin"], async (request) => {
  const { entity, action, limit, cursor } = parseQuery(request, auditListQuerySchema);
  let query = createAdminClient().from("audit_logs")
    .select("id,actor_id,action,entity,entity_id,metadata,ip,created_at")
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (entity) query = query.eq("entity", entity);
  if (action) query = query.eq("action", action);
  if (cursor) query = query.lt("created_at", cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null });
}, { querySchema: auditListQuerySchema });
