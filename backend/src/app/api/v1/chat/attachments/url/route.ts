import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { chatAttachmentUrlQuerySchema } from "@/schemas/chat";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `chat-attachment-url:${user.id}`);
  const { scope, message_id: messageId } = parseQuery(request, chatAttachmentUrlQuerySchema);

  const table = scope === "community" ? "community_messages" : "dm_messages";
  const result = await supabase
    .from(table)
    .select("id,attachment_path,deleted_at,status")
    .eq("id", messageId)
    .maybeSingle();
  const message = assertSupabase(result);

  if (!message || message.deleted_at || message.status !== "visible" || !message.attachment_path) {
    throw new ApiError(404, "ATTACHMENT_NOT_FOUND", "Attachment not found");
  }

  const signed = await createAdminClient()
    .storage.from("chat-attachments")
    .createSignedUrl(message.attachment_path, 15 * 60);
  if (signed.error) {
    throw new ApiError(500, "ATTACHMENT_LINK_FAILED", "Unable to create attachment link");
  }

  return Response.json({ url: signed.data.signedUrl, expires_in: 900 });
}, { querySchema: chatAttachmentUrlQuerySchema });
