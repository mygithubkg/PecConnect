import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { notificationReadSchema } from "@/schemas/moderation";
import { z } from "zod";

export const PATCH = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  await parseJson(request, notificationReadSchema);
  const result = await supabase.from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id,read_at")
    .maybeSingle();
  const notification = assertSupabase(result);
  if (!notification) throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification not found");
  appCache.invalidatePrefix(`notifications:${user.id}:`);
  return Response.json(notification);
});
