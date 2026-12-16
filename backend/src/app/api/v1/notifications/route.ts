import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { notificationListQuerySchema } from "@/schemas/moderation";

export const GET = withAuth(async (request, { supabase, user }) => {
  const { unread, limit, cursor } = parseQuery(request, notificationListQuerySchema);
  const queryKey = `${unread ?? ""}:${limit}:${cursor ?? ""}`;
  const payload = await appCache.getOrSet(`notifications:${user.id}:${queryKey}`, 10_000, async () => {
    let query = supabase.from("notifications")
      .select("id,type,payload,read_at,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit + 1);
    if (unread) query = query.is("read_at", null);
    else if (unread === false) query = query.not("read_at", "is", null);
    if (cursor) query = query.lt("created_at", cursor);
    const rows = assertSupabase(await query) ?? [];
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    return { items, nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null };
  });
  return Response.json(payload);
}, { querySchema: notificationListQuerySchema });
