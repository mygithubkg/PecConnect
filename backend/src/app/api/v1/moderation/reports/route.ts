import { withRole } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { reportListQuerySchema } from "@/schemas/moderation";

export const GET = withRole(["moderator", "admin"], async (request) => {
  const { status, limit, cursor } = parseQuery(request, reportListQuerySchema);
  const admin = createAdminClient();
  let query = admin
    .from("reports")
    .select("id,reporter_id,target_type,target_id,reason,details,status,resolved_by,resolution_note,created_at,updated_at")
    .eq("status", status)
    .order("created_at", { ascending: true })
    .limit(limit + 1);
  if (cursor) query = query.gt("created_at", cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > limit;
  const slice = rows.slice(0, limit);

  const communityMsgIds = slice
    .filter((item) => item.target_type === "community_message")
    .map((item) => item.target_id);
  const dmMsgIds = slice
    .filter((item) => item.target_type === "dm_message")
    .map((item) => item.target_id);

  const [communityMsgsRes, dmMsgsRes] = await Promise.all([
    communityMsgIds.length
      ? admin.from("community_messages").select("id,body,attachment_name,status,deleted_at").in("id", communityMsgIds)
      : Promise.resolve({ data: [], error: null }),
    dmMsgIds.length
      ? admin.from("dm_messages").select("id,body,attachment_name,status,deleted_at").in("id", dmMsgIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const previewMap = new Map<string, string>();
  for (const msg of [...(communityMsgsRes.data ?? []), ...(dmMsgsRes.data ?? [])]) {
    const label = msg.deleted_at
      ? "[Deleted message]"
      : msg.status === "hidden"
        ? `[Hidden] ${msg.body || msg.attachment_name || ""}`
        : msg.body || (msg.attachment_name ? `[Attachment] ${msg.attachment_name}` : "");
    if (label) previewMap.set(msg.id, label.slice(0, 240));
  }

  const items = slice.map((item) => ({
    ...item,
    target_preview: previewMap.get(item.target_id) ?? null,
  }));

  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null });
}, { querySchema: reportListQuerySchema });
