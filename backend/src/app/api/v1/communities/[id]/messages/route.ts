import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit, requestAddress } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { chatMessageCreateSchema, chatMessagesQuerySchema } from "@/schemas/chat";
import { hydrateChatMessages, parseUuidSegment } from "@/services/chat";
import { countLinks, isNewAccount } from "@/services/content-filter";

const messageFields =
  "id,community_id,sender_id,reply_to_id,body,attachment_path,attachment_name,attachment_mime,attachment_size,status,edited_at,deleted_at,created_at,updated_at";

async function assertCommunityMembership(
  supabase: Parameters<Parameters<typeof withAuth>[0]>[1]["supabase"],
  communityId: string,
  userId: string,
) {
  const [communityRes, membershipRes] = await Promise.all([
    supabase.from("communities").select("id,is_archived").eq("id", communityId).maybeSingle(),
    supabase
      .from("community_members")
      .select("user_id")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const community = assertSupabase(communityRes);
  if (!community || community.is_archived) {
    throw new ApiError(404, "COMMUNITY_NOT_FOUND", "Community not found");
  }
  const membership = assertSupabase(membershipRes);
  if (!membership) {
    throw new ApiError(403, "COMMUNITY_MEMBERSHIP_REQUIRED", "Join this community to access its live chat");
  }
}

export const GET = withAuth(async (request, { supabase, user }) => {
  const communityId = parseUuidSegment(request, -2, "Community ID");
  const { limit, cursor } = parseQuery(request, chatMessagesQuerySchema);
  await assertCommunityMembership(supabase, communityId, user.id);

  let query = supabase
    .from("community_messages")
    .select(messageFields)
    .eq("community_id", communityId)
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
  const items = await hydrateChatMessages(supabase, user.id, chronological, "community_messages");

  return Response.json({ items, nextCursor });
}, { querySchema: chatMessagesQuerySchema });

export const POST = withAuth(async (request, { supabase, user, profile }) => {
  const rateGroup = isNewAccount(profile.created_at) ? "write_new" : "chat";
  await enforceRateLimit(rateGroup, `community-chat:user:${user.id}`);
  await enforceRateLimit(rateGroup, `community-chat:ip:${requestAddress(request)}`);

  const communityId = parseUuidSegment(request, -2, "Community ID");
  const input = await parseJson(request, chatMessageCreateSchema);
  await assertCommunityMembership(supabase, communityId, user.id);

  if (input.attachment_path && !input.attachment_path.startsWith(`community/${communityId}/${user.id}/`)) {
    throw new ApiError(400, "INVALID_ATTACHMENT_PATH", "Attachment path does not match this community");
  }
  if (isNewAccount(profile.created_at) && countLinks(input.body) > 1) {
    throw new ApiError(400, "LINK_LIMIT_EXCEEDED", "New accounts may include at most one link per message");
  }

  if (input.reply_to_id) {
    const replyRes = await supabase
      .from("community_messages")
      .select("id")
      .eq("id", input.reply_to_id)
      .eq("community_id", communityId)
      .maybeSingle();
    if (!assertSupabase(replyRes)) {
      throw new ApiError(404, "REPLY_TARGET_NOT_FOUND", "Reply target message was not found in this community");
    }
  }

  const insertRes = await supabase
    .from("community_messages")
    .insert({
      community_id: communityId,
      sender_id: user.id,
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

  appCache.invalidatePrefix("communities:");
  const [hydrated] = await hydrateChatMessages(supabase, user.id, [created], "community_messages");
  return Response.json(hydrated, { status: 201 });
});
