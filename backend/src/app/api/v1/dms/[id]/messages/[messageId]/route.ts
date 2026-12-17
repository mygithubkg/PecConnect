import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { chatMessageUpdateSchema } from "@/schemas/chat";
import { hydrateChatMessages, parseUuidSegment } from "@/services/chat";

const messageFields =
  "id,conversation_id,sender_id,recipient_id,reply_to_id,body,attachment_path,attachment_name,attachment_mime,attachment_size,status,edited_at,deleted_at,created_at,updated_at";

export const PATCH = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("chat", `dm-chat-edit:${user.id}`);
  const conversationId = parseUuidSegment(request, -3, "Conversation ID");
  const messageId = parseUuidSegment(request, -1, "Message ID");
  const input = await parseJson(request, chatMessageUpdateSchema);

  const existingRes = await supabase
    .from("dm_messages")
    .select(messageFields)
    .eq("id", messageId)
    .eq("conversation_id", conversationId)
    .maybeSingle();
  const existing = assertSupabase(existingRes);
  if (!existing) throw new ApiError(404, "MESSAGE_NOT_FOUND", "Message not found");
  if (existing.sender_id !== user.id) throw new ApiError(403, "FORBIDDEN", "You can only edit your own messages");
  if (existing.deleted_at) throw new ApiError(409, "MESSAGE_DELETED", "Deleted messages cannot be edited");

  const updatedRes = await supabase
    .from("dm_messages")
    .update({ body: input.body, edited_at: new Date().toISOString() })
    .eq("id", messageId)
    .eq("conversation_id", conversationId)
    .eq("sender_id", user.id)
    .select(messageFields)
    .single();
  const updated = assertSupabase(updatedRes);
  if (!updated) throw new ApiError(500, "MESSAGE_UPDATE_FAILED", "Unable to edit message");

  const [hydrated] = await hydrateChatMessages(supabase, user.id, [updated], "dm_messages");
  return Response.json(hydrated);
});

export const DELETE = withAuth(async (request, { supabase, user, profile }) => {
  await enforceRateLimit("chat", `dm-chat-delete:${user.id}`);
  const conversationId = parseUuidSegment(request, -3, "Conversation ID");
  const messageId = parseUuidSegment(request, -1, "Message ID");
  const admin = createAdminClient();

  const existingRes = await admin
    .from("dm_messages")
    .select(messageFields)
    .eq("id", messageId)
    .eq("conversation_id", conversationId)
    .maybeSingle();
  const existing = assertSupabase(existingRes);
  if (!existing) throw new ApiError(404, "MESSAGE_NOT_FOUND", "Message not found");

  const isStaff = profile.role === "admin" || profile.role === "moderator";
  if (existing.sender_id !== user.id && !isStaff) {
    throw new ApiError(403, "FORBIDDEN", "You can only delete your own messages");
  }
  if (existing.deleted_at) {
    const [hydrated] = await hydrateChatMessages(supabase, user.id, [existing], "dm_messages");
    return Response.json(hydrated);
  }

  const client = existing.sender_id === user.id ? supabase : admin;
  const updatedRes = await client
    .from("dm_messages")
    .update({
      body: "",
      deleted_at: new Date().toISOString(),
      attachment_path: null,
      attachment_name: null,
      attachment_mime: null,
      attachment_size: null,
    })
    .eq("id", messageId)
    .eq("conversation_id", conversationId)
    .select(messageFields)
    .single();
  const updated = assertSupabase(updatedRes);
  if (!updated) throw new ApiError(500, "MESSAGE_DELETE_FAILED", "Unable to delete message");

  const [hydrated] = await hydrateChatMessages(supabase, user.id, [updated], "dm_messages");
  return Response.json(hydrated);
});
