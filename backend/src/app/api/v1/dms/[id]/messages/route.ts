import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { chatMessageCreateSchema, chatMessagesQuerySchema } from "@/schemas/chat";
import { hydrateChatMessages, parseUuidSegment } from "@/services/chat";
import { countLinks, isNewAccount } from "@/services/content-filter";

const messageFields =
  "id,conversation_id,sender_id,recipient_id,reply_to_id,body,attachment_path,attachment_name,attachment_mime,attachment_size,status,edited_at,deleted_at,created_at,updated_at";

async function loadConversationContext(
  supabase: Parameters<Parameters<typeof withAuth>[0]>[1]["supabase"],
  conversationId: string,
  userId: string,
) {
  const convRes = await supabase
    .from("dm_conversations")
    .select("id,user_one_id,user_two_id,user_one_last_read_at,user_two_last_read_at")
    .eq("id", conversationId)
    .maybeSingle();
  const conv = assertSupabase(convRes);
  if (!conv || (conv.user_one_id !== userId && conv.user_two_id !== userId)) {
    throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");
  }
  const isUserOne = conv.user_one_id === userId;
  const peerId = isUserOne ? conv.user_two_id : conv.user_one_id;
  const otherLastReadAt = isUserOne ? conv.user_two_last_read_at : conv.user_one_last_read_at;

  const blocksRes = await supabase
    .from("user_blocks")
    .select("blocker_id,blocked_id")
    .or(
      `and(blocker_id.eq.${userId},blocked_id.eq.${peerId}),and(blocker_id.eq.${peerId},blocked_id.eq.${userId})`,
    );
  const blocks = assertSupabase(blocksRes) ?? [];
  return {
    conv,
    peerId,
    otherLastReadAt,
    blockedByMe: blocks.some((b) => b.blocker_id === userId),
    blockedMe: blocks.some((b) => b.blocker_id === peerId),
  };
}

export const GET = withAuth(async (request, { supabase, user }) => {
  const conversationId = parseUuidSegment(request, -2, "Conversation ID");
  const { limit, cursor } = parseQuery(request, chatMessagesQuerySchema);
  const context = await loadConversationContext(supabase, conversationId, user.id);

  let query = supabase
    .from("dm_messages")
    .select(messageFields)
    .eq("conversation_id", conversationId)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (cursor) query = query.lt("created_at", cursor);

  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const nextCursor = hasMore ? page[page.length - 1]?.created_at ?? null : null;
  const chronological = page.reverse();
  const items = await hydrateChatMessages(supabase, user.id, chronological, "dm_messages");

  return Response.json({
    items,
    nextCursor,
    conversation: {
      id: context.conv.id,
      peer_id: context.peerId,
      other_last_read_at: context.otherLastReadAt,
      blocked_by_me: context.blockedByMe,
      blocked_me: context.blockedMe,
    },
  });
}, { querySchema: chatMessagesQuerySchema });

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  const rateGroup = isNewAccount(profile.created_at) ? "write_new" : "chat";
  await enforceRateLimit(rateGroup, `dm-chat:user:${user.id}`);
  await enforceRateLimit(rateGroup, `dm-chat:ip:${requestAddress(request)}`);

  const conversationId = parseUuidSegment(request, -2, "Conversation ID");
  const input = await parseJson(request, chatMessageCreateSchema);
  const context = await loadConversationContext(supabase, conversationId, user.id);

  if (context.blockedByMe) {
    throw new ApiError(403, "USER_BLOCKED", "Unblock this member to send messages");
  }
  if (context.blockedMe) {
    throw new ApiError(403, "USER_BLOCKED", "You cannot send messages to this member");
  }

  const admin = createAdminClient();
  const [recipientRes, privacyRes] = await Promise.all([
    admin.from("profiles").select("is_verified,status").eq("id", context.peerId).maybeSingle(),
    admin.from("privacy_settings").select("allow_direct_messages").eq("user_id", context.peerId).maybeSingle(),
  ]);
  const recipient = assertSupabase(recipientRes);
  if (!recipient || !recipient.is_verified || recipient.status !== "active") {
    throw new ApiError(403, "RECIPIENT_UNAVAILABLE", "This member cannot receive messages right now");
  }
  const privacy = assertSupabase(privacyRes);
  if (privacy && privacy.allow_direct_messages === false) {
    throw new ApiError(403, "DMS_DISABLED", "This member has disabled incoming direct messages");
  }

  if (input.attachment_path && !input.attachment_path.startsWith(`dm/${conversationId}/${user.id}/`)) {
    throw new ApiError(400, "INVALID_ATTACHMENT_PATH", "Attachment path does not match this conversation");
  }
  if (isNewAccount(profile.created_at) && countLinks(input.body) > 1) {
    throw new ApiError(400, "LINK_LIMIT_EXCEEDED", "New accounts may include at most one link per message");
  }

  if (input.reply_to_id) {
    const replyRes = await supabase
      .from("dm_messages")
      .select("id")
      .eq("id", input.reply_to_id)
      .eq("conversation_id", conversationId)
      .maybeSingle();
    if (!assertSupabase(replyRes)) {
      throw new ApiError(404, "REPLY_TARGET_NOT_FOUND", "Reply target message was not found in this conversation");
    }
  }

  const insertRes = await supabase
    .from("dm_messages")
    .insert({
      conversation_id: conversationId,
      sender_id: user.id,
      recipient_id: context.peerId,
      reply_to_id: input.reply_to_id ?? null,
      body: input.body,
      attachment_path: input.attachment_path ?? null,
      attachment_name: input.attachment_name ?? null,
      attachment_mime: input.attachment_mime ?? null,
      attachment_size: input.attachment_size ?? null,
    })
    .select(messageFields)
    .single();
  const created = assertSupabase(insertRes);
  if (!created) throw new ApiError(500, "MESSAGE_SEND_FAILED", "Unable to send message");

  const [hydrated] = await hydrateChatMessages(supabase, user.id, [created], "dm_messages");
  return Response.json(hydrated, { status: 201 });
});
