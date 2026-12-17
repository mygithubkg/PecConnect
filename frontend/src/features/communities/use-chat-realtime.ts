"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { ChatMessage, DmConversation } from "@/lib/api/models";
import { getChatAttachmentUrl, markCommunityRead, markDmRead } from "@/lib/api/workspace";

export type ConnectionState = "connecting" | "connected" | "reconnecting";

export type TypingUser = {
  user_id: string;
  full_name: string;
};

type MessagePage = {
  items: ChatMessage[];
  nextCursor?: string | null;
  conversation?: {
    id: string;
    peer_id: string;
    other_last_read_at: string;
    blocked_by_me: boolean;
    blocked_me: boolean;
  };
};

export type SenderLookupEntry = {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  headline: string | null;
  member_type: "student" | "alumni" | null;
};

type RawMessageRecord = {
  id: string;
  community_id?: string;
  conversation_id?: string;
  sender_id: string;
  recipient_id?: string;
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
};

function mergeMessageIntoPages(
  current: InfiniteData<MessagePage> | undefined,
  incoming: ChatMessage,
): InfiniteData<MessagePage> {
  if (!current || current.pages.length === 0) {
    return { pages: [{ items: [incoming], nextCursor: null }], pageParams: [undefined] };
  }

  let updatedExisting = false;
  const nextPages = current.pages.map((page) => {
    const idx = page.items.findIndex((item) => item.id === incoming.id);
    if (idx === -1) return page;
    updatedExisting = true;
    return {
      ...page,
      items: page.items.with(idx, {
        ...page.items[idx],
        ...incoming,
        attachment_url: incoming.deleted_at ? null : (incoming.attachment_url ?? page.items[idx].attachment_url),
      }),
    };
  });

  if (updatedExisting) {
    return { ...current, pages: nextPages };
  }

  const firstPage = nextPages[0];
  const mergedItems = [...firstPage.items, incoming].toSorted(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id),
  );
  return {
    ...current,
    pages: nextPages.with(0, { ...firstPage, items: mergedItems }),
  };
}

export function useChatRealtime({
  myUserId,
  myDisplayName,
  activeScope,
  activeTargetId,
  senderLookup,
  enabled = true,
}: Readonly<{
  myUserId: string | undefined;
  myDisplayName: string;
  activeScope: "community" | "dm" | null;
  activeTargetId: string | null;
  senderLookup: Map<string, SenderLookupEntry>;
  enabled?: boolean;
}>) {
  const queryClient = useQueryClient();
  const roomKey = activeScope && activeTargetId ? `${activeScope}:${activeTargetId}` : "";
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [typingState, setTypingState] = useState<{
    roomKey: string;
    entries: Map<string, { full_name: string; expiresAt: number }>;
  }>(() => ({ roomKey: "", entries: new Map() }));
  const [roomStatus, setRoomStatus] = useState<{ roomKey: string; state: ConnectionState }>({
    roomKey: "",
    state: "connected",
  });

  const roomChannelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const senderLookupRef = useRef(senderLookup);
  const activeScopeRef = useRef(activeScope);
  const activeTargetIdRef = useRef(activeTargetId);

  useEffect(() => {
    senderLookupRef.current = senderLookup;
    activeScopeRef.current = activeScope;
    activeTargetIdRef.current = activeTargetId;
  }, [activeScope, activeTargetId, senderLookup]);

  // Keep Supabase Realtime JWT in sync with current browser session
  useEffect(() => {
    if (!myUserId) return;
    const supabase = createBrowserSupabaseClient();
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (mounted && data.session?.access_token) {
        void supabase.realtime.setAuth(data.session.access_token);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        void supabase.realtime.setAuth(session.access_token);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [myUserId]);

  // Global online presence + user-scoped DM conversation updates + community unread sync
  useEffect(() => {
    if (!myUserId || !enabled) return;
    const supabase = createBrowserSupabaseClient();

    const presenceChannel = supabase
      .channel("presence:pec-connect", {
        config: { presence: { key: myUserId } },
      })
      .on("presence", { event: "sync" }, () => {
        const state = presenceChannel.presenceState<{ user_id?: string }>();
        const ids = new Set<string>();
        for (const [key, entries] of Object.entries(state)) {
          ids.add(key);
          for (const entry of entries) {
            if (entry.user_id) ids.add(entry.user_id);
          }
        }
        setOnlineUserIds(ids);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void presenceChannel.track({ user_id: myUserId, online_at: new Date().toISOString() });
        }
      });

    const inboxChannel = supabase
      .channel(`inbox:${myUserId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "dm_conversations", filter: `user_one_id=eq.${myUserId}` },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: ["dms"] });
          const next = payload.new as { id?: string; user_two_last_read_at?: string } | undefined;
          if (next?.id && activeScopeRef.current === "dm" && activeTargetIdRef.current === next.id) {
            queryClient.setQueryData<InfiniteData<MessagePage>>(["dms", next.id, "messages"], (curr) => {
              if (!curr) return curr;
              return {
                ...curr,
                pages: curr.pages.map((page) =>
                  page.conversation
                    ? {
                        ...page,
                        conversation: {
                          ...page.conversation,
                          other_last_read_at: next.user_two_last_read_at ?? page.conversation.other_last_read_at,
                        },
                      }
                    : page,
                ),
              };
            });
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "dm_conversations", filter: `user_two_id=eq.${myUserId}` },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: ["dms"] });
          const next = payload.new as { id?: string; user_one_last_read_at?: string } | undefined;
          if (next?.id && activeScopeRef.current === "dm" && activeTargetIdRef.current === next.id) {
            queryClient.setQueryData<InfiniteData<MessagePage>>(["dms", next.id, "messages"], (curr) => {
              if (!curr) return curr;
              return {
                ...curr,
                pages: curr.pages.map((page) =>
                  page.conversation
                    ? {
                        ...page,
                        conversation: {
                          ...page.conversation,
                          other_last_read_at: next.user_one_last_read_at ?? page.conversation.other_last_read_at,
                        },
                      }
                    : page,
                ),
              };
            });
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "community_messages" },
        (payload) => {
          const next = payload.new as { community_id?: string; sender_id?: string } | undefined;
          if (!next?.community_id) return;
          if (activeScopeRef.current !== "community" || activeTargetIdRef.current !== next.community_id) {
            void queryClient.invalidateQueries({ queryKey: ["communities"] });
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(presenceChannel);
      void supabase.removeChannel(inboxChannel);
    };
  }, [enabled, myUserId, queryClient]);

  // Prune expired typing indicators periodically
  useEffect(() => {
    if (typingState.entries.size === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setTypingState((prev) => {
        let changed = false;
        const next = new Map<string, { full_name: string; expiresAt: number }>();
        for (const [id, entry] of prev.entries.entries()) {
          if (entry.expiresAt > now) next.set(id, entry);
          else changed = true;
        }
        return changed ? { roomKey: prev.roomKey, entries: next } : prev;
      });
    }, 800);
    return () => window.clearInterval(interval);
  }, [typingState.entries.size]);

  // Active chat room channel (messages + typing broadcast)
  useEffect(() => {
    if (!myUserId || !enabled || !activeScope || !activeTargetId) {
      roomChannelRef.current = null;
      return;
    }

    const currentRoomKey = `${activeScope}:${activeTargetId}`;
    const supabase = createBrowserSupabaseClient();
    const table = activeScope === "community" ? "community_messages" : "dm_messages";
    const filterColumn = activeScope === "community" ? "community_id" : "conversation_id";
    const queryKey =
      activeScope === "community"
        ? ["communities", activeTargetId, "messages"]
        : ["dms", activeTargetId, "messages"];

    const channelName = `chat:${activeScope}:${activeTargetId}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `${filterColumn}=eq.${activeTargetId}`,
        },
        (payload) => {
          const raw = payload.new as RawMessageRecord | undefined;
          if (!raw?.id) return;

          if (raw.status === "hidden") {
            queryClient.setQueryData<InfiniteData<MessagePage>>(queryKey, (curr) => {
              if (!curr) return curr;
              return {
                ...curr,
                pages: curr.pages.map((page) => ({
                  ...page,
                  items: page.items.filter((item) => item.id !== raw.id),
                })),
              };
            });
            return;
          }

          const knownSender = senderLookupRef.current.get(raw.sender_id);
          const currentData = queryClient.getQueryData<InfiniteData<MessagePage>>(queryKey);
          const allLoaded = currentData?.pages.flatMap((page) => page.items) ?? [];
          const replyTarget = raw.reply_to_id ? allLoaded.find((item) => item.id === raw.reply_to_id) : undefined;
          const existingMessage = allLoaded.find((item) => item.id === raw.id);

          const isDeleted = Boolean(raw.deleted_at);
          const hydrated: ChatMessage = {
            ...raw,
            body: isDeleted ? "" : raw.body,
            attachment_path: isDeleted ? null : raw.attachment_path,
            attachment_name: isDeleted ? null : raw.attachment_name,
            attachment_mime: isDeleted ? null : raw.attachment_mime,
            attachment_size: isDeleted ? null : raw.attachment_size,
            attachment_url: isDeleted ? null : (existingMessage?.attachment_url ?? null),
            sender: knownSender ?? existingMessage?.sender ?? {
              id: raw.sender_id,
              username: raw.sender_id,
              full_name: "PEC member",
              avatar_url: null,
              headline: null,
              member_type: null,
            },
            reply_to: raw.reply_to_id
              ? replyTarget
                ? {
                    id: replyTarget.id,
                    sender_id: replyTarget.sender_id,
                    sender_name: replyTarget.sender.full_name ?? "PEC member",
                    body: replyTarget.deleted_at ? "" : replyTarget.body,
                    attachment_name: replyTarget.deleted_at ? null : replyTarget.attachment_name,
                    deleted_at: replyTarget.deleted_at,
                  }
                : (existingMessage?.reply_to ?? null)
              : null,
          };

          queryClient.setQueryData<InfiniteData<MessagePage>>(queryKey, (curr) =>
            mergeMessageIntoPages(curr, hydrated),
          );

          // Fetch signed attachment URL or sender profile if missing
          if (!isDeleted && raw.attachment_path && !existingMessage?.attachment_url) {
            void getChatAttachmentUrl(activeScope, raw.id)
              .then(({ url }) => {
                queryClient.setQueryData<InfiniteData<MessagePage>>(queryKey, (curr) => {
                  if (!curr) return curr;
                  return {
                    ...curr,
                    pages: curr.pages.map((page) => ({
                      ...page,
                      items: page.items.map((item) =>
                        item.id === raw.id ? { ...item, attachment_url: url } : item,
                      ),
                    })),
                  };
                });
              })
              .catch(() => undefined);
          } else if (!knownSender && !existingMessage) {
            void queryClient.invalidateQueries({ queryKey });
          }

          if (payload.eventType === "INSERT" && raw.sender_id !== myUserId) {
            setTypingState((prev) => {
              if (!prev.entries.has(raw.sender_id)) return prev;
              const next = new Map(prev.entries);
              next.delete(raw.sender_id);
              return { roomKey: prev.roomKey, entries: next };
            });

            if (document.visibilityState === "visible") {
              if (activeScope === "community") {
                void markCommunityRead(activeTargetId).then(() => {
                  void queryClient.invalidateQueries({ queryKey: ["communities"] });
                }).catch(() => undefined);
              } else {
                void markDmRead(activeTargetId).then(() => {
                  queryClient.setQueryData<{ items: DmConversation[] }>(["dms"], (curr) =>
                    curr
                      ? {
                          ...curr,
                          items: curr.items.map((conv) =>
                            conv.id === activeTargetId ? { ...conv, unread_count: 0 } : conv,
                          ),
                        }
                      : curr,
                  );
                }).catch(() => undefined);
              }
            }
          }
        },
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const data = payload as { user_id?: string; full_name?: string; is_typing?: boolean } | undefined;
        if (!data?.user_id || data.user_id === myUserId) return;
        const userId = data.user_id;
        const expiresAt = Date.now() + 3200;
        setTypingState((prev) => {
          const base = prev.roomKey === currentRoomKey ? prev.entries : new Map<string, { full_name: string; expiresAt: number }>();
          const next = new Map(base);
          if (data.is_typing) {
            next.set(userId, {
              full_name: data.full_name || "Someone",
              expiresAt,
            });
          } else {
            next.delete(userId);
          }
          return { roomKey: currentRoomKey, entries: next };
        });
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") setRoomStatus({ roomKey: currentRoomKey, state: "connected" });
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setRoomStatus({ roomKey: currentRoomKey, state: "reconnecting" });
        }
      });

    roomChannelRef.current = channel;

    return () => {
      roomChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [activeScope, activeTargetId, enabled, myUserId, queryClient]);

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      const channel = roomChannelRef.current;
      if (!channel || !myUserId) return;
      const now = Date.now();
      if (isTyping && now - lastTypingSentRef.current < 1400) return;
      lastTypingSentRef.current = isTyping ? now : 0;
      void channel.send({
        type: "broadcast",
        event: "typing",
        payload: {
          user_id: myUserId,
          full_name: myDisplayName,
          is_typing: isTyping,
        },
      });
    },
    [myDisplayName, myUserId],
  );

  const typingUsers = useMemo<TypingUser[]>(() => {
    if (!roomKey || typingState.roomKey !== roomKey) return [];
    const list: TypingUser[] = [];
    for (const [user_id, entry] of typingState.entries.entries()) {
      list.push({ user_id, full_name: entry.full_name });
    }
    return list;
  }, [roomKey, typingState]);

  const connectionState: ConnectionState = !enabled || !roomKey
    ? "connected"
    : roomStatus.roomKey === roomKey
      ? roomStatus.state
      : "connecting";

  return {
    onlineUserIds,
    typingUsers,
    connectionState,
    sendTyping,
  };
}
