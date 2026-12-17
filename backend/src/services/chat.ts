import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ApiError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase";
import { attachUsernames, toBaseUsername } from "@/lib/username";

export type ChatMemberProfile = {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  headline: string | null;
  member_type: "student" | "alumni" | null;
  branch: string | null;
  graduation_year: number | null;
  current_year: number | null;
  current_company: string | null;
  current_role: string | null;
  open_to_chat: boolean;
  is_discoverable: boolean;
};

export type RawChatMessage = {
  id: string;
  sender_id: string;
  reply_to_id: string | null;
  body: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
  status: string;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  community_id?: string;
  conversation_id?: string;
  recipient_id?: string;
};

export function parseUuidSegment(request: Request, indexFromEnd: number, label = "ID"): string {
  const segment = new URL(request.url).pathname.split("/").at(indexFromEnd);
  const parsed = z.string().uuid().safeParse(segment);
  if (!parsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", `${label} is invalid`);
  }
  return parsed.data;
}

export function fallbackMemberProfile(userId: string): ChatMemberProfile {
  return {
    id: userId,
    username: userId,
    full_name: "PEC member",
    avatar_url: null,
    headline: null,
    member_type: null,
    branch: null,
    graduation_year: null,
    current_year: null,
    current_company: null,
    current_role: null,
    open_to_chat: false,
    is_discoverable: false,
  };
}

/**
 * Loads privacy-filtered member profiles for a set of user IDs.
 * Members who disabled `profile_discoverable` remain visible to themselves
 * and render with a minimal anonymous placeholder for other viewers.
 */
export async function hydrateMemberProfiles(
  supabase: SupabaseClient,
  viewerId: string,
  userIds: string[],
): Promise<Map<string, ChatMemberProfile>> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, ChatMemberProfile>();
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from("member_directory")
    .select(
      "id,full_name,avatar_url,headline,member_type,branch,graduation_year,current_year,current_company,current_role,open_to_chat",
    )
    .in("id", uniqueIds);
  if (error) {
    throw new ApiError(500, "MEMBER_LOOKUP_FAILED", "Unable to load member details");
  }

  const withUsernames = await attachUsernames(supabase, viewerId, data ?? []);
  for (const row of withUsernames) {
    map.set(row.id, {
      id: row.id,
      username: row.username,
      full_name: row.full_name,
      avatar_url: row.avatar_url,
      headline: row.headline,
      member_type: row.member_type,
      branch: row.branch,
      graduation_year: row.graduation_year,
      current_year: row.current_year,
      current_company: row.current_company,
      current_role: row.current_role,
      open_to_chat: row.open_to_chat ?? false,
      is_discoverable: true,
    });
  }

  if (uniqueIds.includes(viewerId) && !map.has(viewerId)) {
    const [ownProfileRes, ownPrivacyRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id,full_name,avatar_url,headline,member_type,branch,graduation_year,current_year,current_company,current_role")
        .eq("id", viewerId)
        .maybeSingle(),
      supabase
        .from("privacy_settings")
        .select("open_to_chat")
        .eq("user_id", viewerId)
        .maybeSingle(),
    ]);
    if (ownProfileRes.data) {
      const own = ownProfileRes.data;
      map.set(viewerId, {
        id: own.id,
        username: toBaseUsername(own.full_name) || own.id,
        full_name: own.full_name,
        avatar_url: own.avatar_url,
        headline: own.headline,
        member_type: own.member_type,
        branch: own.branch,
        graduation_year: own.graduation_year,
        current_year: own.current_year,
        current_company: own.current_company,
        current_role: own.current_role,
        open_to_chat: ownPrivacyRes.data?.open_to_chat ?? false,
        is_discoverable: false,
      });
    }
  }

  for (const id of uniqueIds) {
    if (!map.has(id)) {
      map.set(id, fallbackMemberProfile(id));
    }
  }

  return map;
}

export async function signAttachmentUrls(paths: Array<string | null>): Promise<Map<string, string>> {
  const uniquePaths = Array.from(new Set(paths.filter((path): path is string => Boolean(path))));
  const result = new Map<string, string>();
  if (uniquePaths.length === 0) return result;

  const storage = createAdminClient().storage.from("chat-attachments");
  const signed = await storage.createSignedUrls(uniquePaths, 15 * 60);
  if (!signed.error && signed.data) {
    for (const item of signed.data) {
      if (item.path && item.signedUrl) {
        result.set(item.path, item.signedUrl);
      }
    }
  }
  return result;
}

export async function hydrateChatMessages<T extends RawChatMessage>(
  supabase: SupabaseClient,
  viewerId: string,
  rows: T[],
  table: "community_messages" | "dm_messages",
) {
  if (rows.length === 0) return [];

  const replyIds = Array.from(new Set(rows.map((row) => row.reply_to_id).filter((id): id is string => Boolean(id))));
  const replyById = new Map<string, {
    id: string;
    sender_id: string;
    body: string;
    attachment_name: string | null;
    deleted_at: string | null;
    status: string;
  }>();

  if (replyIds.length > 0) {
    const missingReplyIds = replyIds.filter((replyId) => !rows.some((row) => row.id === replyId));
    for (const row of rows) {
      if (replyIds.includes(row.id)) {
        replyById.set(row.id, {
          id: row.id,
          sender_id: row.sender_id,
          body: row.body,
          attachment_name: row.attachment_name,
          deleted_at: row.deleted_at,
          status: row.status,
        });
      }
    }
    if (missingReplyIds.length > 0) {
      const { data: replyRows } = await supabase
        .from(table)
        .select("id,sender_id,body,attachment_name,deleted_at,status")
        .in("id", missingReplyIds);
      for (const reply of replyRows ?? []) {
        replyById.set(reply.id, reply);
      }
    }
  }

  const profileIds = [
    ...rows.map((row) => row.sender_id),
    ...Array.from(replyById.values()).map((reply) => reply.sender_id),
  ];

  const [profiles, signedUrls] = await Promise.all([
    hydrateMemberProfiles(supabase, viewerId, profileIds),
    signAttachmentUrls(rows.map((row) => (row.deleted_at ? null : row.attachment_path))),
  ]);

  return rows.map((row) => {
    const sender = profiles.get(row.sender_id) ?? fallbackMemberProfile(row.sender_id);
    const replyRaw = row.reply_to_id ? replyById.get(row.reply_to_id) : undefined;
    const replySender = replyRaw ? profiles.get(replyRaw.sender_id) ?? fallbackMemberProfile(replyRaw.sender_id) : null;
    const isDeleted = Boolean(row.deleted_at);

    return {
      ...row,
      body: isDeleted ? "" : row.body,
      attachment_path: isDeleted ? null : row.attachment_path,
      attachment_name: isDeleted ? null : row.attachment_name,
      attachment_mime: isDeleted ? null : row.attachment_mime,
      attachment_size: isDeleted ? null : row.attachment_size,
      attachment_url: !isDeleted && row.attachment_path ? (signedUrls.get(row.attachment_path) ?? null) : null,
      sender: {
        id: sender.id,
        username: sender.username,
        full_name: sender.full_name,
        avatar_url: sender.avatar_url,
        headline: sender.headline,
        member_type: sender.member_type,
      },
      reply_to: replyRaw
        ? {
            id: replyRaw.id,
            sender_id: replyRaw.sender_id,
            sender_name: replySender?.full_name ?? "PEC member",
            body: replyRaw.deleted_at ? "" : replyRaw.body,
            attachment_name: replyRaw.deleted_at ? null : replyRaw.attachment_name,
            deleted_at: replyRaw.deleted_at,
          }
        : null,
    };
  });
}

export function normalizeConversationPair(a: string, b: string): { userOneId: string; userTwoId: string } {
  const first = a.toLowerCase();
  const second = b.toLowerCase();
  return first < second
    ? { userOneId: first, userTwoId: second }
    : { userOneId: second, userTwoId: first };
}
