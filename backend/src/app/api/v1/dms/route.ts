import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase, isMissingDatabaseObjectError } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { dmCreateSchema } from "@/schemas/chat";
import {
  fallbackMemberProfile,
  hydrateMemberProfiles,
  normalizeConversationPair,
} from "@/services/chat";

type RawConversationOverview = {
  id: string;
  user_one_id: string;
  user_two_id: string;
  user_one_last_read_at: string;
  user_two_last_read_at: string;
  last_message_at: string;
  last_message_preview: string;
  last_message_sender_id: string | null;
  created_at: string;
  unread_count?: number;
};

export const GET = withAuth(async (_request, { supabase, user }) => {
  const [conversationsRes, blocksRes] = await Promise.all([
    supabase.rpc("get_dm_conversations_overview"),
    supabase
      .from("user_blocks")
      .select("blocker_id,blocked_id")
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
  ]);

  if (isMissingDatabaseObjectError(conversationsRes.error) || isMissingDatabaseObjectError(blocksRes.error)) {
    return Response.json({ items: [], schema_ready: false });
  }

  const rows = (assertSupabase(conversationsRes) ?? []) as RawConversationOverview[];
  const blocks = assertSupabase(blocksRes) ?? [];

  const blockedByMe = new Set<string>();
  const blockedMe = new Set<string>();
  for (const row of blocks) {
    if (row.blocker_id === user.id) blockedByMe.add(row.blocked_id);
    if (row.blocked_id === user.id) blockedMe.add(row.blocker_id);
  }

  const peerIds = rows.map((row) => (row.user_one_id === user.id ? row.user_two_id : row.user_one_id));
  const profiles = await hydrateMemberProfiles(supabase, user.id, peerIds);

  return Response.json({
    items: rows.map((row) => {
      const isUserOne = row.user_one_id === user.id;
      const peerId = isUserOne ? row.user_two_id : row.user_one_id;
      const myLastReadAt = isUserOne ? row.user_one_last_read_at : row.user_two_last_read_at;
      const otherLastReadAt = isUserOne ? row.user_two_last_read_at : row.user_one_last_read_at;

      return {
        id: row.id,
        peer_id: peerId,
        peer: profiles.get(peerId) ?? fallbackMemberProfile(peerId),
        my_last_read_at: myLastReadAt,
        other_last_read_at: otherLastReadAt,
        last_message_at: row.last_message_at,
        last_message_preview: row.last_message_preview,
        last_message_sender_id: row.last_message_sender_id,
        unread_count: Number(row.unread_count ?? 0),
        blocked_by_me: blockedByMe.has(peerId),
        blocked_me: blockedMe.has(peerId),
        created_at: row.created_at,
      };
    }),
    schema_ready: true,
  });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `dm-create:user:${user.id}`);
  await enforceRateLimit("write", `dm-create:ip:${requestAddress(request)}`);

  const { recipient_id: recipientId } = await parseJson(request, dmCreateSchema);
  if (recipientId === user.id) {
    throw new ApiError(400, "CANNOT_MESSAGE_SELF", "You cannot start a direct message with yourself");
  }

  const { userOneId, userTwoId } = normalizeConversationPair(user.id, recipientId);
  const admin = createAdminClient();

  const [existingRes, recipientRes, privacyRes, blockRes] = await Promise.all([
    supabase
      .from("dm_conversations")
      .select(
        "id,user_one_id,user_two_id,user_one_last_read_at,user_two_last_read_at,last_message_at,last_message_preview,last_message_sender_id,created_at",
      )
      .eq("user_one_id", userOneId)
      .eq("user_two_id", userTwoId)
      .maybeSingle(),
    admin.from("profiles").select("id,is_verified,status").eq("id", recipientId).maybeSingle(),
    admin.from("privacy_settings").select("allow_direct_messages").eq("user_id", recipientId).maybeSingle(),
    admin
      .from("user_blocks")
      .select("blocker_id,blocked_id")
      .or(
        `and(blocker_id.eq.${user.id},blocked_id.eq.${recipientId}),and(blocker_id.eq.${recipientId},blocked_id.eq.${user.id})`,
      ),
  ]);

  const recipient = assertSupabase(recipientRes);
  if (!recipient || !recipient.is_verified || recipient.status !== "active") {
    throw new ApiError(404, "MEMBER_NOT_FOUND", "This member is not available for messaging");
  }

  const blocks = assertSupabase(blockRes) ?? [];
  const blockedByMe = blocks.some((b) => b.blocker_id === user.id);
  const blockedMe = blocks.some((b) => b.blocker_id === recipientId);

  const existing = assertSupabase(existingRes);
  const profiles = await hydrateMemberProfiles(supabase, user.id, [recipientId]);
  const peer = profiles.get(recipientId) ?? fallbackMemberProfile(recipientId);

  const formatRow = (row: RawConversationOverview) => {
    const isUserOne = row.user_one_id === user.id;
    return {
      id: row.id,
      peer_id: recipientId,
      peer,
      my_last_read_at: isUserOne ? row.user_one_last_read_at : row.user_two_last_read_at,
      other_last_read_at: isUserOne ? row.user_two_last_read_at : row.user_one_last_read_at,
      last_message_at: row.last_message_at,
      last_message_preview: row.last_message_preview,
      last_message_sender_id: row.last_message_sender_id,
      unread_count: 0,
      blocked_by_me: blockedByMe,
      blocked_me: blockedMe,
      created_at: row.created_at,
    };
  };

  if (existing) {
    return Response.json(formatRow(existing));
  }

  if (blockedByMe || blockedMe) {
    throw new ApiError(403, "USER_BLOCKED", "Direct messaging is blocked between you and this member");
  }
  const recipientPrivacy = assertSupabase(privacyRes);
  if (recipientPrivacy && recipientPrivacy.allow_direct_messages === false) {
    throw new ApiError(403, "DMS_DISABLED", "This member has disabled incoming direct messages");
  }

  const insertRes = await admin
    .from("dm_conversations")
    .insert({ user_one_id: userOneId, user_two_id: userTwoId })
    .select(
      "id,user_one_id,user_two_id,user_one_last_read_at,user_two_last_read_at,last_message_at,last_message_preview,last_message_sender_id,created_at",
    )
    .single();

  if (insertRes.error?.code === "23505") {
    const racedRes = await admin
      .from("dm_conversations")
      .select(
        "id,user_one_id,user_two_id,user_one_last_read_at,user_two_last_read_at,last_message_at,last_message_preview,last_message_sender_id,created_at",
      )
      .eq("user_one_id", userOneId)
      .eq("user_two_id", userTwoId)
      .single();
    const raced = assertSupabase(racedRes);
    if (!raced) throw new ApiError(500, "DM_CREATE_FAILED", "Unable to start conversation");
    return Response.json(formatRow(raced));
  }

  const created = assertSupabase(insertRes);
  if (!created) throw new ApiError(500, "DM_CREATE_FAILED", "Unable to start conversation");
  return Response.json(formatRow(created), { status: 201 });
});
