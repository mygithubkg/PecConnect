"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  BookOpenText,
  Compass,
  Hash,
  MessageCircleQuestion,
  MessageSquare,
  Search,
  ShieldCheck,
  UserCheck,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMyProfile } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { ChatMessage, Community, DmConversation } from "@/lib/api/models";
import {
  blockUser,
  createOrOpenDm,
  createPost,
  deleteCommunityMessage,
  deleteDmMessage,
  editCommunityMessage,
  editDmMessage,
  joinCommunity,
  leaveCommunity,
  listCommunities,
  listCommunityMembers,
  listCommunityMessages,
  listDmConversations,
  listDmMessages,
  listPosts,
  markCommunityRead,
  markDmRead,
  sendCommunityMessage,
  sendDmMessage,
  unblockUser,
  type ChatMessageInput,
} from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ChatThread } from "@/features/communities/chat-thread";
import { NewDmDialog } from "@/features/communities/new-dm-dialog";
import { useChatRealtime, type SenderLookupEntry } from "@/features/communities/use-chat-realtime";

type WorkspaceSelection =
  | { kind: "browse" }
  | { kind: "community"; communityId: string }
  | { kind: "dm"; conversationId: string };

type CommunityTab = "chat" | "questions" | "members" | "about";

const questionSchema = z.object({
  title: z.string().trim().min(1, "Add a question title.").max(200),
  body: z.string().trim().min(1, "Add some details.").max(20000),
  tags: z.string().max(400),
  is_anonymous: z.boolean(),
});
type QuestionValues = z.infer<typeof questionSchema>;

function flattenChronologicalMessages(pages: Array<{ items: ChatMessage[] }> | undefined): ChatMessage[] {
  if (!pages?.length) return [];
  const byId = new Map<string, ChatMessage>();
  for (const page of pages) {
    for (const msg of page.items) {
      byId.set(msg.id, msg);
    }
  }
  return Array.from(byId.values()).toSorted(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id),
  );
}

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const dateStr = formatLocalDate(iso, "yyyy-MM-dd");
  const todayStr = formatLocalDate(new Date().toISOString(), "yyyy-MM-dd");
  return dateStr === todayStr ? formatLocalDate(iso, "h:mm a") : formatLocalDate(iso, "d MMM");
}

function isCommunityTab(value: string | null): value is CommunityTab {
  return value === "chat" || value === "questions" || value === "members" || value === "about";
}

export function CommunitiesWorkspace({
  initialCommunityId,
}: Readonly<{
  initialCommunityId?: string;
}>) {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialDmId = searchParams.get("dm");
  const initialPeerId = searchParams.get("peer");
  const initialTabParam = searchParams.get("tab");

  const [selection, setSelection] = useState<WorkspaceSelection>(() => {
    if (initialCommunityId) return { kind: "community", communityId: initialCommunityId };
    if (initialDmId) return { kind: "dm", conversationId: initialDmId };
    return { kind: "browse" };
  });
  const [mobilePaneOpen, setMobilePaneOpen] = useState<boolean>(Boolean(initialCommunityId || initialDmId));
  const [communityTab, setCommunityTab] = useState<CommunityTab>(() =>
    isCommunityTab(initialTabParam) ? initialTabParam : "chat",
  );
  const [sidebarFilter, setSidebarFilter] = useState("");
  const [memberSearchDraft, setMemberSearchDraft] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);

  const handledPeerRef = useRef<string | null>(null);

  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const communities = useQuery({ queryKey: ["communities"], queryFn: () => listCommunities() });
  const dms = useQuery({ queryKey: ["dms"], queryFn: () => listDmConversations() });

  const myId = profile.data?.id;
  const myRole = profile.data?.role ?? "member";
  const myDisplayName = profile.data?.full_name || "PEC member";

  // Debounce member search inside Members tab
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMemberSearch(memberSearchDraft.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [memberSearchDraft]);

  const communityList = useMemo(() => communities.data?.items ?? [], [communities.data?.items]);
  const dmList = useMemo(() => dms.data?.items ?? [], [dms.data?.items]);

  const activeCommunity: Community | undefined =
    selection.kind === "community"
      ? communityList.find((item) => item.id === selection.communityId)
      : undefined;

  const activeDm: DmConversation | undefined =
    selection.kind === "dm"
      ? dmList.find((item) => item.id === selection.conversationId)
      : undefined;

  const isSelectedCommunityMember = Boolean(activeCommunity?.is_member);

  // Community chat messages
  const communityMessagesQuery = useInfiniteQuery({
    queryKey: ["communities", selection.kind === "community" ? selection.communityId : "", "messages"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listCommunityMessages(selection.kind === "community" ? selection.communityId : "", {
        limit: 40,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(
      selection.kind === "community" &&
        communityTab === "chat" &&
        activeCommunity?.is_member,
    ),
  });

  // Community Q&A posts
  const communityPostsQuery = useInfiniteQuery({
    queryKey: ["posts", "community", selection.kind === "community" ? selection.communityId : ""],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listPosts({
        community_id: selection.kind === "community" ? selection.communityId : "",
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(selection.kind === "community" && communityTab === "questions" && activeCommunity),
  });

  // Community members list
  const communityMembersQuery = useInfiniteQuery({
    queryKey: [
      "communities",
      selection.kind === "community" ? selection.communityId : "",
      "members",
      memberSearch,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listCommunityMembers(selection.kind === "community" ? selection.communityId : "", {
        q: memberSearch || undefined,
        limit: 40,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(selection.kind === "community" && activeCommunity && (communityTab === "members" || communityTab === "chat")),
  });

  // DM chat messages
  const dmMessagesQuery = useInfiniteQuery({
    queryKey: ["dms", selection.kind === "dm" ? selection.conversationId : "", "messages"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      listDmMessages(selection.kind === "dm" ? selection.conversationId : "", {
        limit: 40,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(selection.kind === "dm"),
  });

  // Lookup map of known sender profiles for instant Realtime rendering
  const senderLookup = useMemo(() => {
    const map = new Map<string, SenderLookupEntry>();
    if (profile.data) {
      map.set(profile.data.id, {
        id: profile.data.id,
        username: profile.data.username || profile.data.id,
        full_name: profile.data.full_name,
        avatar_url: profile.data.avatar_url,
        headline: profile.data.headline,
        member_type: profile.data.member_type,
      });
    }
    for (const conv of dmList) {
      map.set(conv.peer.id, {
        id: conv.peer.id,
        username: conv.peer.username,
        full_name: conv.peer.full_name,
        avatar_url: conv.peer.avatar_url,
        headline: conv.peer.headline,
        member_type: conv.peer.member_type,
      });
    }
    for (const page of communityMembersQuery.data?.pages ?? []) {
      for (const member of page.items) {
        map.set(member.profile.id, {
          id: member.profile.id,
          username: member.profile.username,
          full_name: member.profile.full_name,
          avatar_url: member.profile.avatar_url,
          headline: member.profile.headline,
          member_type: member.profile.member_type,
        });
      }
    }
    return map;
  }, [communityMembersQuery.data?.pages, dmList, profile.data]);

  const activeRealtimeScope =
    selection.kind === "community" && communityTab === "chat" && isSelectedCommunityMember
      ? "community"
      : selection.kind === "dm"
        ? "dm"
        : null;

  const activeRealtimeTarget =
    activeRealtimeScope === "community" && selection.kind === "community"
      ? selection.communityId
      : activeRealtimeScope === "dm" && selection.kind === "dm"
        ? selection.conversationId
        : null;

  const chatSchemaReady = communities.data?.schema_ready !== false && dms.data?.schema_ready !== false;

  const { onlineUserIds, typingUsers, connectionState, sendTyping } = useChatRealtime({
    myUserId: myId,
    myDisplayName,
    activeScope: activeRealtimeScope,
    activeTargetId: activeRealtimeTarget,
    senderLookup,
    enabled: chatSchemaReady,
  });

  // Mutations
  const openDmMutation = useMutation({
    mutationFn: (recipientId: string) => createOrOpenDm(recipientId),
    onSuccess: (conv) => {
      queryClient.setQueryData<{ items: DmConversation[] }>(["dms"], (curr) => {
        if (!curr) return { items: [conv] };
        const exists = curr.items.some((item) => item.id === conv.id);
        return {
          items: exists
            ? curr.items.map((item) => (item.id === conv.id ? conv : item))
            : [conv, ...curr.items],
        };
      });
      setSelection({ kind: "dm", conversationId: conv.id });
      setMobilePaneOpen(true);
      window.history.replaceState(null, "", `/communities?dm=${encodeURIComponent(conv.id)}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Unable to start a direct message with this member.");
    },
  });

  const openDm = openDmMutation.mutate;

  // Open ?peer=<userId> link automatically when coming from a member profile
  useEffect(() => {
    if (!initialPeerId || !myId || initialPeerId === myId) return;
    if (handledPeerRef.current === initialPeerId) return;
    handledPeerRef.current = initialPeerId;
    openDm(initialPeerId);
  }, [initialPeerId, myId, openDm]);

  // Mark active room as read when opened
  useEffect(() => {
    if (selection.kind === "community" && communityTab === "chat" && activeCommunity?.is_member) {
      if ((activeCommunity.unread_count ?? 0) > 0) {
        void markCommunityRead(selection.communityId)
          .then(() => {
            queryClient.setQueryData<{ items: Community[] }>(["communities"], (curr) =>
              curr
                ? {
                    ...curr,
                    items: curr.items.map((c) =>
                      c.id === selection.communityId ? { ...c, unread_count: 0 } : c,
                    ),
                  }
                : curr,
            );
          })
          .catch(() => undefined);
      }
    }
    if (selection.kind === "dm" && activeDm && activeDm.unread_count > 0) {
      void markDmRead(selection.conversationId)
        .then(() => {
          queryClient.setQueryData<{ items: DmConversation[] }>(["dms"], (curr) =>
            curr
              ? {
                  ...curr,
                  items: curr.items.map((conv) =>
                    conv.id === selection.conversationId ? { ...conv, unread_count: 0 } : conv,
                  ),
                }
              : curr,
          );
        })
        .catch(() => undefined);
    }
  }, [activeCommunity, activeDm, communityTab, queryClient, selection]);

  const joinMutation = useMutation({
    mutationFn: (communityId: string) => joinCommunity(communityId),
    onSuccess: async (_res, communityId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["communities"] }),
        queryClient.invalidateQueries({ queryKey: ["communities", communityId, "members"] }),
      ]);
      toast.success("You joined the community.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not join this community."),
  });

  const leaveMutation = useMutation({
    mutationFn: (communityId: string) => leaveCommunity(communityId),
    onSuccess: async (_res, communityId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["communities"] }),
        queryClient.invalidateQueries({ queryKey: ["communities", communityId, "members"] }),
      ]);
      toast.success("You left the community.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not leave this community."),
  });

  const blockMutation = useMutation({
    mutationFn: ({ userId, block }: { userId: string; block: boolean }) =>
      block ? blockUser(userId) : unblockUser(userId),
    onSuccess: async (_res, { block }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dms"] }),
        selection.kind === "dm"
          ? queryClient.invalidateQueries({ queryKey: ["dms", selection.conversationId, "messages"] })
          : Promise.resolve(),
      ]);
      toast.success(block ? "Member blocked." : "Member unblocked.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update block status."),
  });

  const questionForm = useForm<QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: { title: "", body: "", tags: "", is_anonymous: false },
  });

  const createQuestion = useMutation({
    mutationFn: (values: QuestionValues) =>
      createPost({
        community_id: selection.kind === "community" ? selection.communityId : "",
        title: values.title,
        body: values.body,
        tags: values.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 10),
        is_anonymous: values.is_anonymous,
      }),
    onSuccess: async () => {
      questionForm.reset();
      setComposerOpen(false);
      if (selection.kind === "community") {
        await queryClient.invalidateQueries({ queryKey: ["posts", "community", selection.communityId] });
      }
      toast.success("Your question was posted.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not post your question."),
  });

  if (profile.isLoading || communities.isLoading) {
    return <LoadingState label="Loading communities and chat" />;
  }
  if (profile.isError || communities.isError) {
    return (
      <RetryState
        title="We couldn’t load communities"
        onRetry={() => {
          void profile.refetch();
          void communities.refetch();
          void dms.refetch();
        }}
      />
    );
  }

  const filterNeedle = sidebarFilter.trim().toLowerCase();
  const joinedCommunities = communityList.filter((c) => c.is_member);
  const availableCommunities = communityList.filter((c) => !c.is_member);

  const visibleJoined = filterNeedle
    ? joinedCommunities.filter((c) => c.name.toLowerCase().includes(filterNeedle))
    : joinedCommunities;
  const visibleAvailable = filterNeedle
    ? availableCommunities.filter((c) => c.name.toLowerCase().includes(filterNeedle))
    : availableCommunities;
  const visibleDms = filterNeedle
    ? dmList.filter((conv) => (conv.peer.full_name || "PEC member").toLowerCase().includes(filterNeedle))
    : dmList;

  function selectBrowse() {
    setSelection({ kind: "browse" });
    setMobilePaneOpen(true);
    window.history.replaceState(null, "", "/communities");
  }

  function selectCommunity(communityId: string, tab: CommunityTab = "chat") {
    setSelection({ kind: "community", communityId });
    setCommunityTab(tab);
    setMemberSearchDraft("");
    setMemberSearch("");
    setComposerOpen(false);
    setMobilePaneOpen(true);
    window.history.replaceState(null, "", `/communities/${communityId}`);
  }

  function selectDm(conversationId: string) {
    setSelection({ kind: "dm", conversationId });
    setMobilePaneOpen(true);
    window.history.replaceState(null, "", `/communities?dm=${encodeURIComponent(conversationId)}`);
  }

  const communityMessages = flattenChronologicalMessages(communityMessagesQuery.data?.pages);
  const dmMessages = flattenChronologicalMessages(dmMessagesQuery.data?.pages);
  const dmMeta = dmMessagesQuery.data?.pages[0]?.conversation;
  const activePeer = activeDm?.peer;
  const dmBlockedByMe = dmMeta?.blocked_by_me ?? activeDm?.blocked_by_me ?? false;
  const dmBlockedMe = dmMeta?.blocked_me ?? activeDm?.blocked_me ?? false;
  const otherLastReadAt = dmMeta?.other_last_read_at ?? activeDm?.other_last_read_at;

  const memberItems = communityMembersQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const postItems = communityPostsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className={cn("chat-workspace", mobilePaneOpen && "chat-workspace-pane-open")}>
      {/* Left Navigation Sidebar: Joined Communities, Direct Messages, Discover */}
      <aside className="chat-sidebar" aria-label="Communities and direct messages">
        <div className="chat-sidebar-header">
          <div>
            <span className="eyebrow">PEC Network</span>
            <h1>Communities</h1>
          </div>
          <div className="chat-sidebar-actions">
            <NewDmDialog
              onlineUserIds={onlineUserIds}
              isPending={openDmMutation.isPending}
              onSelectMember={(memberId) => openDmMutation.mutate(memberId)}
            />
          </div>
        </div>

        <div className="chat-sidebar-search-wrap">
          <label className="chat-sidebar-search" htmlFor="communities-sidebar-filter">
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">Filter communities and direct messages</span>
            <input
              id="communities-sidebar-filter"
              type="search"
              value={sidebarFilter}
              onChange={(event) => setSidebarFilter(event.target.value)}
              placeholder="Filter chats & groups…"
            />
          </label>
          <button
            type="button"
            className={cn("chat-browse-button", selection.kind === "browse" && "chat-browse-button-active")}
            onClick={selectBrowse}
          >
            <Compass size={16} aria-hidden="true" />
            <span>Browse all communities</span>
            <span className="chat-count-chip">{communityList.length}</span>
          </button>
        </div>

        <div className="chat-sidebar-scroll">
          <section className="chat-nav-section" aria-labelledby="joined-communities-heading">
            <div className="chat-nav-heading">
              <h2 id="joined-communities-heading">My communities</h2>
              <span>{joinedCommunities.length}</span>
            </div>
            {visibleJoined.length === 0 ? (
              <p className="chat-nav-empty">
                {joinedCommunities.length === 0
                  ? "Join any community below to start chatting."
                  : "No joined communities match your filter."}
              </p>
            ) : (
              <ul className="chat-nav-list">
                {visibleJoined.map((community) => {
                  const isActive = selection.kind === "community" && selection.communityId === community.id;
                  const unread = community.unread_count ?? 0;
                  return (
                    <li key={community.id}>
                      <button
                        type="button"
                        className={cn("chat-nav-row", isActive && "chat-nav-row-active")}
                        onClick={() => selectCommunity(community.id)}
                      >
                        <span className="chat-channel-badge" aria-hidden="true">
                          <Hash size={15} />
                        </span>
                        <span className="chat-nav-copy">
                          <strong>{community.name}</strong>
                          <small>{community.member_count ?? 0} members</small>
                        </span>
                        {unread > 0 && (
                          <span className="chat-unread-pill" aria-label={`${unread} unread messages`}>
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="chat-nav-section" aria-labelledby="direct-messages-heading">
            <div className="chat-nav-heading">
              <h2 id="direct-messages-heading">Personal messages</h2>
              <span>{dmList.length}</span>
            </div>
            {dms.isLoading ? (
              <p className="chat-nav-empty">Loading conversations…</p>
            ) : visibleDms.length === 0 ? (
              <p className="chat-nav-empty">
                {dmList.length === 0
                  ? "No personal messages yet. Click New message or message someone from a community."
                  : "No conversations match your filter."}
              </p>
            ) : (
              <ul className="chat-nav-list">
                {visibleDms.map((conv) => {
                  const isActive = selection.kind === "dm" && selection.conversationId === conv.id;
                  const isOnline = onlineUserIds.has(conv.peer_id);
                  const peerName = conv.peer.full_name || "PEC member";
                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        className={cn("chat-nav-row", isActive && "chat-nav-row-active")}
                        onClick={() => selectDm(conv.id)}
                      >
                        <span className="avatar-presence-wrap">
                          <MemberAvatar src={conv.peer.avatar_url} name={peerName} size={34} />
                          {isOnline && <span className="presence-dot" aria-hidden="true" />}
                        </span>
                        <span className="chat-nav-copy">
                          <span className="chat-nav-title-row">
                            <strong>{peerName}</strong>
                            <time dateTime={conv.last_message_at}>{formatShortTime(conv.last_message_at)}</time>
                          </span>
                          <small>
                            {conv.last_message_sender_id === myId ? "You: " : ""}
                            {conv.last_message_preview || "Start chatting"}
                          </small>
                        </span>
                        {conv.unread_count > 0 && (
                          <span className="chat-unread-pill" aria-label={`${conv.unread_count} unread messages`}>
                            {conv.unread_count > 99 ? "99+" : conv.unread_count}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {visibleAvailable.length > 0 && (
            <section className="chat-nav-section" aria-labelledby="discover-communities-heading">
              <div className="chat-nav-heading">
                <h2 id="discover-communities-heading">Join communities</h2>
                <span>{visibleAvailable.length}</span>
              </div>
              <ul className="chat-nav-list">
                {visibleAvailable.map((community) => (
                  <li key={community.id} className="chat-quick-join-item">
                    <button
                      type="button"
                      className={cn(
                        "chat-nav-row",
                        selection.kind === "community" && selection.communityId === community.id && "chat-nav-row-active",
                      )}
                      onClick={() => selectCommunity(community.id)}
                    >
                      <span className="chat-channel-badge chat-channel-badge-muted" aria-hidden="true">
                        <Hash size={15} />
                      </span>
                      <span className="chat-nav-copy">
                        <strong>{community.name}</strong>
                        <small>{community.member_count ?? 0} members</small>
                      </span>
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={joinMutation.isPending}
                      aria-label={`Join ${community.name}`}
                      onClick={() => joinMutation.mutate(community.id)}
                    >
                      Join
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </aside>

      {/* Right Main Stage: Browse Directory, Active Community, or Active Personal DM */}
      <section className="chat-stage" aria-label="Active conversation or community">
        {selection.kind === "browse" && (
          <div className="chat-browse-stage">
            <div className="chat-mobile-topbar">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMobilePaneOpen(false)}>
                <ArrowLeft size={16} /> All chats
              </Button>
            </div>
            <header className="feature-heading">
              <div>
                <span className="eyebrow">Admin-curated PEC spaces</span>
                <h2>Explore fixed communities</h2>
                <p>
                  Join as many communities as you like — no approval required. Chat live with members, ask questions,
                  or message peers directly.
                </p>
              </div>
              <span className="feature-heading-icon"><UsersRound /></span>
            </header>

            {!chatSchemaReady && (
              <div className="chat-blocked-notice" role="status">
                <span>
                  Real-time chat and personal messaging tables are not installed in Supabase yet. Apply{" "}
                  <code>backend/supabase/migrations/202612170001_communities_chat_and_dms.sql</code> to enable live chat.
                </span>
              </div>
            )}

            {communityList.length === 0 ? (
              <EmptyState
                title="Communities are getting started"
                message="Administrators haven’t published any communities yet. Check back soon."
              />
            ) : (
              <div className="community-grid">
                {communityList.map((community) => {
                  const isMember = Boolean(community.is_member);
                  return (
                    <Card key={community.id} className="community-card">
                      <CardHeader>
                        <div className="community-card-badges">
                          <span className="community-type">{community.type.replaceAll("_", " ")}</span>
                          {isMember && (
                            <span className="community-joined-badge">
                              <UserCheck size={13} aria-hidden="true" /> Joined
                            </span>
                          )}
                        </div>
                        <h3>{community.name}</h3>
                        <p>{community.description || "A place for PEC members to connect and share."}</p>
                      </CardHeader>
                      <CardContent>
                        <span className="community-visibility">
                          {community.member_count ?? 0} {(community.member_count ?? 0) === 1 ? "member" : "members"} · Instant join
                        </span>
                        <div className="community-card-actions">
                          <Button
                            type="button"
                            variant={isMember ? "outline" : "default"}
                            disabled={joinMutation.isPending || leaveMutation.isPending}
                            onClick={() =>
                              isMember ? leaveMutation.mutate(community.id) : joinMutation.mutate(community.id)
                            }
                          >
                            {isMember ? "Leave" : "Join community"}
                          </Button>
                          <Button
                            type="button"
                            variant={isMember ? "default" : "outline"}
                            onClick={() => selectCommunity(community.id, "chat")}
                          >
                            {isMember ? "Open chat" : "View"} <ArrowRight size={15} />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {selection.kind === "community" && !activeCommunity && (
          <div className="chat-browse-stage">
            <div className="chat-mobile-topbar">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMobilePaneOpen(false)}>
                <ArrowLeft size={16} /> Back to chats
              </Button>
            </div>
            <EmptyState title="Community not found" message="This community may have been archived by an administrator." />
          </div>
        )}

        {selection.kind === "community" && activeCommunity && (
          <div className="chat-room-shell">
            <header className="chat-room-header">
              <div className="chat-room-title-row">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="chat-mobile-back"
                  aria-label="Back to communities and chats"
                  onClick={() => setMobilePaneOpen(false)}
                >
                  <ArrowLeft size={18} />
                </Button>
                <span className="chat-channel-badge chat-channel-badge-lg" aria-hidden="true">
                  <Hash size={18} />
                </span>
                <div className="chat-room-heading">
                  <div className="chat-room-name-row">
                    <h2>{activeCommunity.name}</h2>
                    <span className="community-type">{activeCommunity.type.replaceAll("_", " ")}</span>
                  </div>
                  <p>
                    {activeCommunity.member_count ?? 0}{" "}
                    {(activeCommunity.member_count ?? 0) === 1 ? "member" : "members"}
                    {activeCommunity.description ? ` · ${activeCommunity.description}` : ""}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant={activeCommunity.is_member ? "outline" : "default"}
                size="sm"
                disabled={joinMutation.isPending || leaveMutation.isPending}
                onClick={() =>
                  activeCommunity.is_member
                    ? leaveMutation.mutate(activeCommunity.id)
                    : joinMutation.mutate(activeCommunity.id)
                }
              >
                {activeCommunity.is_member ? "Leave community" : "Join community"}
              </Button>
            </header>

            <nav className="feature-tabs chat-room-tabs" role="tablist" aria-label="Community sections">
              <button
                type="button"
                role="tab"
                aria-selected={communityTab === "chat"}
                className={cn("feature-tab", communityTab === "chat" && "feature-tab-active")}
                onClick={() => setCommunityTab("chat")}
              >
                <MessageSquare size={16} aria-hidden="true" /> Live chat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={communityTab === "questions"}
                className={cn("feature-tab", communityTab === "questions" && "feature-tab-active")}
                onClick={() => setCommunityTab("questions")}
              >
                <MessageCircleQuestion size={16} aria-hidden="true" /> Questions
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={communityTab === "members"}
                className={cn("feature-tab", communityTab === "members" && "feature-tab-active")}
                onClick={() => setCommunityTab("members")}
              >
                <UsersRound size={16} aria-hidden="true" /> Members ({activeCommunity.member_count ?? 0})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={communityTab === "about"}
                className={cn("feature-tab", communityTab === "about" && "feature-tab-active")}
                onClick={() => setCommunityTab("about")}
              >
                <BookOpenText size={16} aria-hidden="true" /> About
              </button>
            </nav>

            {communityTab === "chat" && (
              activeCommunity.is_member ? (
                <ChatThread
                  key={`community:${activeCommunity.id}`}
                  scope="community"
                  targetId={activeCommunity.id}
                  currentUserId={myId ?? ""}
                  currentUserRole={myRole}
                  messages={communityMessages}
                  isLoading={communityMessagesQuery.isLoading}
                  isError={communityMessagesQuery.isError}
                  onRetry={() => void communityMessagesQuery.refetch()}
                  hasOlder={Boolean(communityMessagesQuery.hasNextPage)}
                  isLoadingOlder={communityMessagesQuery.isFetchingNextPage}
                  onLoadOlder={() => void communityMessagesQuery.fetchNextPage()}
                  onlineUserIds={onlineUserIds}
                  typingUsers={typingUsers}
                  connectionState={connectionState}
                  placeholder={`Message #${activeCommunity.name}…`}
                  onTypingChange={sendTyping}
                  onSend={async (input: ChatMessageInput) => {
                    const created = await sendCommunityMessage(activeCommunity.id, input);
                    queryClient.setQueryData<InfiniteData<{ items: ChatMessage[]; nextCursor?: string | null }>>(
                      ["communities", activeCommunity.id, "messages"],
                      (curr) => {
                        if (!curr || curr.pages.length === 0) {
                          return { pages: [{ items: [created], nextCursor: null }], pageParams: [undefined] };
                        }
                        const exists = curr.pages.some((p) => p.items.some((m) => m.id === created.id));
                        if (exists) return curr;
                        return {
                          ...curr,
                          pages: curr.pages.with(0, {
                            ...curr.pages[0],
                            items: [...curr.pages[0].items, created],
                          }),
                        };
                      },
                    );
                  }}
                  onEdit={async (messageId, body) => {
                    const updated = await editCommunityMessage(activeCommunity.id, messageId, body);
                    queryClient.setQueryData<InfiniteData<{ items: ChatMessage[]; nextCursor?: string | null }>>(
                      ["communities", activeCommunity.id, "messages"],
                      (curr) =>
                        curr
                          ? {
                              ...curr,
                              pages: curr.pages.map((p) => ({
                                ...p,
                                items: p.items.map((m) => (m.id === updated.id ? updated : m)),
                              })),
                            }
                          : curr,
                    );
                  }}
                  onDelete={async (messageId) => {
                    const deleted = await deleteCommunityMessage(activeCommunity.id, messageId);
                    queryClient.setQueryData<InfiniteData<{ items: ChatMessage[]; nextCursor?: string | null }>>(
                      ["communities", activeCommunity.id, "messages"],
                      (curr) =>
                        curr
                          ? {
                              ...curr,
                              pages: curr.pages.map((p) => ({
                                ...p,
                                items: p.items.map((m) => (m.id === deleted.id ? deleted : m)),
                              })),
                            }
                          : curr,
                    );
                  }}
                />
              ) : (
                <div className="chat-join-gate">
                  <Card className="chat-join-gate-card">
                    <CardContent>
                      <MessageSquare size={28} aria-hidden="true" />
                      <h3>Join {activeCommunity.name} to access live chat</h3>
                      <p>
                        Communities are open to all verified PEC members with instant joining — no approval needed. Join
                        to read messages and chat in real time.
                      </p>
                      <Button
                        type="button"
                        disabled={joinMutation.isPending}
                        onClick={() => joinMutation.mutate(activeCommunity.id)}
                      >
                        {joinMutation.isPending ? "Joining…" : `Join ${activeCommunity.name}`}
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              )
            )}

            {communityTab === "questions" && (
              <div className="chat-tab-scroll">
                <section className="feature-section">
                  <div className="feature-results-heading">
                    <h3>Community questions</h3>
                    {activeCommunity.is_member ? (
                      <Button type="button" size="sm" onClick={() => setComposerOpen((open) => !open)}>
                        {composerOpen ? "Close editor" : "Ask a question"}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={joinMutation.isPending}
                        onClick={() => joinMutation.mutate(activeCommunity.id)}
                      >
                        Join to ask a question
                      </Button>
                    )}
                  </div>

                  {composerOpen && (
                    <Card className="question-composer">
                      <CardHeader>
                        <h4>Ask the community</h4>
                        <p>Share enough context to help members give a useful answer.</p>
                      </CardHeader>
                      <CardContent>
                        <form className="form-stack" onSubmit={questionForm.handleSubmit((values) => createQuestion.mutate(values))}>
                          <label className="form-field">
                            <span>Title</span>
                            <input className="field-control" maxLength={200} {...questionForm.register("title")} />
                            {questionForm.formState.errors.title?.message && (
                              <small className="field-error">{questionForm.formState.errors.title.message}</small>
                            )}
                          </label>
                          <label className="form-field">
                            <span>Details</span>
                            <textarea className="field-control field-textarea" rows={5} maxLength={20000} {...questionForm.register("body")} />
                            {questionForm.formState.errors.body?.message && (
                              <small className="field-error">{questionForm.formState.errors.body.message}</small>
                            )}
                          </label>
                          <label className="form-field">
                            <span>Tags</span>
                            <input className="field-control" placeholder="Comma-separated topics" {...questionForm.register("tags")} />
                          </label>
                          <label className="toggle-choice">
                            <span>
                              <strong>Post anonymously</strong>
                              <small>Other members won’t see your name on this question.</small>
                            </span>
                            <input type="checkbox" {...questionForm.register("is_anonymous")} />
                          </label>
                          <Button type="submit" disabled={createQuestion.isPending}>
                            {createQuestion.isPending ? "Posting…" : "Post question"}
                          </Button>
                        </form>
                      </CardContent>
                    </Card>
                  )}

                  {communityPostsQuery.isLoading ? (
                    <LoadingState label="Loading community questions" />
                  ) : communityPostsQuery.isError ? (
                    <RetryState title="We couldn’t load questions" onRetry={() => void communityPostsQuery.refetch()} />
                  ) : postItems.length === 0 ? (
                    <EmptyState title="No questions yet" message="Start a Q&A thread by asking the first question." />
                  ) : (
                    <div className="question-list">
                      {postItems.map((post) => (
                        <Link
                          key={post.id}
                          href={`/communities/${activeCommunity.id}/questions/${post.id}`}
                          className="question-card card-surface"
                        >
                          <span className="eyebrow">{post.is_anonymous ? "Anonymous member" : "Community question"}</span>
                          <h4>{post.title}</h4>
                          <p>{post.body}</p>
                          <span className="question-meta">
                            {post.tags.join(" · ") || "No tags"} <ArrowRight size={15} />
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {communityPostsQuery.hasNextPage && (
                    <Button
                      type="button"
                      variant="outline"
                      className="load-more-button"
                      onClick={() => void communityPostsQuery.fetchNextPage()}
                      disabled={communityPostsQuery.isFetchingNextPage}
                    >
                      {communityPostsQuery.isFetchingNextPage ? "Loading…" : "Load more questions"}
                    </Button>
                  )}
                </section>
              </div>
            )}

            {communityTab === "members" && (
              <div className="chat-tab-scroll">
                <section className="feature-section">
                  <div className="community-members-toolbar">
                    <label className="chat-sidebar-search" htmlFor="community-member-search">
                      <Search size={15} aria-hidden="true" />
                      <span className="sr-only">Search community members</span>
                      <input
                        id="community-member-search"
                        type="search"
                        value={memberSearchDraft}
                        onChange={(event) => setMemberSearchDraft(event.target.value)}
                        placeholder="Search members by name, branch, company…"
                      />
                    </label>
                    <span className="form-help">
                      {memberItems.length}
                      {communityMembersQuery.hasNextPage ? "+" : ""} loaded
                    </span>
                  </div>

                  {communityMembersQuery.isLoading ? (
                    <LoadingState label="Loading community members" />
                  ) : communityMembersQuery.isError ? (
                    <RetryState
                      title="We couldn’t load the member list"
                      onRetry={() => void communityMembersQuery.refetch()}
                    />
                  ) : memberItems.length === 0 ? (
                    <EmptyState
                      title={memberSearch ? "No matching members" : "No members yet"}
                      message={
                        memberSearch
                          ? "Try a different search term."
                          : "Join the community to connect with PEC members."
                      }
                    />
                  ) : (
                    <ul className="community-members-rich-list">
                      {memberItems.map((item) => {
                        const member = item.profile;
                        const isSelf = member.id === myId;
                        const isOnline = onlineUserIds.has(member.id);
                        const displayName = member.full_name || "PEC member";
                        const profileUrl = `/user/${encodeURIComponent(member.username || member.id)}`;
                        const subtitle = [
                          member.headline,
                          member.branch,
                          member.graduation_year ? `Class of ${member.graduation_year}` : null,
                          member.current_company,
                        ]
                          .filter(Boolean)
                          .join(" · ");

                        return (
                          <li key={item.user_id} className="community-member-row card-surface">
                            <div className="community-member-person">
                              <span className="avatar-presence-wrap">
                                <MemberAvatar src={member.avatar_url} name={displayName} size={40} />
                                {isOnline && <span className="presence-dot" aria-label="Online" />}
                              </span>
                              <div className="community-member-meta">
                                <div className="community-member-title">
                                  {member.is_discoverable || isSelf ? (
                                    <Link href={profileUrl} className="member-name">
                                      {displayName}
                                    </Link>
                                  ) : (
                                    <span className="member-name">{displayName}</span>
                                  )}
                                  {item.role !== "member" && (
                                    <span className="membership-role-pill">{item.role}</span>
                                  )}
                                  {isOnline && <span className="online-label-pill">Online</span>}
                                </div>
                                <p>{subtitle || "Verified PEC member"}</p>
                              </div>
                            </div>

                            <div className="community-member-actions">
                              {isSelf ? (
                                <span className="form-help">You</span>
                              ) : (
                                <>
                                  {member.is_discoverable && (
                                    <Button asChild size="sm" variant="ghost">
                                      <Link href={profileUrl}>Profile</Link>
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={openDmMutation.isPending}
                                    aria-label={`Message ${displayName}`}
                                    onClick={() => openDmMutation.mutate(member.id)}
                                  >
                                    <MessageSquare size={14} aria-hidden="true" /> Message
                                  </Button>
                                </>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {communityMembersQuery.hasNextPage && (
                    <Button
                      type="button"
                      variant="outline"
                      className="load-more-button"
                      onClick={() => void communityMembersQuery.fetchNextPage()}
                      disabled={communityMembersQuery.isFetchingNextPage}
                    >
                      {communityMembersQuery.isFetchingNextPage ? "Loading…" : "Load more members"}
                    </Button>
                  )}
                </section>
              </div>
            )}

            {communityTab === "about" && (
              <div className="chat-tab-scroll">
                <Card>
                  <CardContent className="community-about">
                    <span className="eyebrow">About this community</span>
                    <p>{activeCommunity.description || "No description has been added."}</p>
                    <dl>
                      <div>
                        <dt>Type</dt>
                        <dd>{activeCommunity.type.replaceAll("_", " ")}</dd>
                      </div>
                      <div>
                        <dt>Access</dt>
                        <dd>Fixed admin-managed · Open join (no approval required)</dd>
                      </div>
                      <div>
                        <dt>Members</dt>
                        <dd>{activeCommunity.member_count ?? 0}</dd>
                      </div>
                      <div>
                        <dt>Created</dt>
                        <dd>{formatLocalDate(activeCommunity.created_at, "d MMM yyyy")}</dd>
                      </div>
                    </dl>
                    <div className="community-admin-note">
                      <ShieldCheck size={16} aria-hidden="true" />
                      <span>Communities are created and managed by PEC Connect administrators.</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}

        {selection.kind === "dm" && (
          <div className="chat-room-shell">
            <header className="chat-room-header">
              <div className="chat-room-title-row">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="chat-mobile-back"
                  aria-label="Back to communities and chats"
                  onClick={() => setMobilePaneOpen(false)}
                >
                  <ArrowLeft size={18} />
                </Button>
                <span className="avatar-presence-wrap">
                  <MemberAvatar
                    src={activePeer?.avatar_url}
                    name={activePeer?.full_name || "PEC member"}
                    size={40}
                  />
                  {activePeer && onlineUserIds.has(activePeer.id) && (
                    <span className="presence-dot" aria-hidden="true" />
                  )}
                </span>
                <div className="chat-room-heading">
                  <div className="chat-room-name-row">
                    {activePeer ? (
                      <Link
                        href={`/user/${encodeURIComponent(activePeer.username || activePeer.id)}`}
                        className="chat-dm-peer-link"
                      >
                        <h2>{activePeer.full_name || "PEC member"}</h2>
                      </Link>
                    ) : (
                      <h2>Direct message</h2>
                    )}
                    {activePeer && onlineUserIds.has(activePeer.id) && (
                      <span className="online-label-pill">Online</span>
                    )}
                  </div>
                  <p>
                    {activePeer
                      ? [
                          activePeer.headline,
                          activePeer.branch,
                          activePeer.graduation_year ? `Class of ${activePeer.graduation_year}` : null,
                          activePeer.current_company,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Verified PEC member"
                      : "Private 1-on-1 conversation"}
                  </p>
                </div>
              </div>

              {activePeer && (
                <div className="chat-dm-header-actions">
                  <Button asChild type="button" variant="ghost" size="sm">
                    <Link href={`/user/${encodeURIComponent(activePeer.username || activePeer.id)}`}>
                      Profile
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={dmBlockedByMe ? "default" : "outline"}
                    disabled={blockMutation.isPending}
                    onClick={() => blockMutation.mutate({ userId: activePeer.id, block: !dmBlockedByMe })}
                  >
                    <Ban size={14} aria-hidden="true" />
                    {dmBlockedByMe ? "Unblock" : "Block"}
                  </Button>
                </div>
              )}
            </header>

            <ChatThread
              key={`dm:${selection.conversationId}`}
              scope="dm"
              targetId={selection.conversationId}
              currentUserId={myId ?? ""}
              currentUserRole={myRole}
              messages={dmMessages}
              isLoading={dmMessagesQuery.isLoading}
              isError={dmMessagesQuery.isError}
              onRetry={() => void dmMessagesQuery.refetch()}
              hasOlder={Boolean(dmMessagesQuery.hasNextPage)}
              isLoadingOlder={dmMessagesQuery.isFetchingNextPage}
              onLoadOlder={() => void dmMessagesQuery.fetchNextPage()}
              otherLastReadAt={otherLastReadAt}
              onlineUserIds={onlineUserIds}
              typingUsers={typingUsers}
              connectionState={connectionState}
              placeholder={`Message ${activePeer?.full_name || "member"}…`}
              disabledBanner={
                dmBlockedByMe && activePeer ? (
                  <div className="chat-blocked-notice">
                    <span>You blocked {activePeer.full_name || "this member"}. Unblock them to resume messaging.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={blockMutation.isPending}
                      onClick={() => blockMutation.mutate({ userId: activePeer.id, block: false })}
                    >
                      Unblock
                    </Button>
                  </div>
                ) : dmBlockedMe ? (
                  <div className="chat-blocked-notice">
                    <span>You cannot send messages in this conversation.</span>
                  </div>
                ) : undefined
              }
              onTypingChange={sendTyping}
              onSend={async (input: ChatMessageInput) => {
                const created = await sendDmMessage(selection.conversationId, input);
                queryClient.setQueryData<InfiniteData<{ items: ChatMessage[]; nextCursor?: string | null }>>(
                  ["dms", selection.conversationId, "messages"],
                  (curr) => {
                    if (!curr || curr.pages.length === 0) {
                      return { pages: [{ items: [created], nextCursor: null }], pageParams: [undefined] };
                    }
                    const exists = curr.pages.some((p) => p.items.some((m) => m.id === created.id));
                    if (exists) return curr;
                    return {
                      ...curr,
                      pages: curr.pages.with(0, {
                        ...curr.pages[0],
                        items: [...curr.pages[0].items, created],
                      }),
                    };
                  },
                );
                void queryClient.invalidateQueries({ queryKey: ["dms"] });
              }}
              onEdit={async (messageId, body) => {
                const updated = await editDmMessage(selection.conversationId, messageId, body);
                queryClient.setQueryData<InfiniteData<{ items: ChatMessage[]; nextCursor?: string | null }>>(
                  ["dms", selection.conversationId, "messages"],
                  (curr) =>
                    curr
                      ? {
                          ...curr,
                          pages: curr.pages.map((p) => ({
                            ...p,
                            items: p.items.map((m) => (m.id === updated.id ? updated : m)),
                          })),
                        }
                      : curr,
                );
              }}
              onDelete={async (messageId) => {
                const deleted = await deleteDmMessage(selection.conversationId, messageId);
                queryClient.setQueryData<InfiniteData<{ items: ChatMessage[]; nextCursor?: string | null }>>(
                  ["dms", selection.conversationId, "messages"],
                  (curr) =>
                    curr
                      ? {
                          ...curr,
                          pages: curr.pages.map((p) => ({
                            ...p,
                            items: p.items.map((m) => (m.id === deleted.id ? deleted : m)),
                          })),
                        }
                      : curr,
                );
                void queryClient.invalidateQueries({ queryKey: ["dms"] });
              }}
            />
          </div>
        )}
      </section>
    </div>
  );
}
