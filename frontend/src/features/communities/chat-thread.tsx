"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import {
  ArrowDown,
  Check,
  CheckCheck,
  CornerUpLeft,
  Download,
  FileText,
  Loader2,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ReportDialog } from "@/components/features/report-dialog";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/client";
import type { ChatAttachmentUpload, ChatMessage } from "@/lib/api/models";
import { getChatAttachmentUrl, uploadChatAttachment, type ChatMessageInput } from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ConnectionState, TypingUser } from "@/features/communities/use-chat-realtime";

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function dateHeadingLabel(iso: string): string {
  const targetDay = formatLocalDate(iso, "yyyy-MM-dd");
  const nowIso = new Date().toISOString();
  const today = formatLocalDate(nowIso, "yyyy-MM-dd");
  const yesterday = formatLocalDate(new Date(Date.now() - 86_400_000).toISOString(), "yyyy-MM-dd");
  if (targetDay === today) return "Today";
  if (targetDay === yesterday) return "Yesterday";
  return formatLocalDate(iso, "d MMM yyyy");
}

function renderSafeBody(text: string) {
  const urlPattern = /(https?:\/\/[^\s<>"']+)/g;
  const parts = text.split(urlPattern);
  return parts.map((part, idx) => {
    if (part.startsWith("http://") || part.startsWith("https://")) {
      try {
        const parsed = new URL(part);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          return (
            <a
              key={`${idx}-${part}`}
              href={parsed.toString()}
              target="_blank"
              rel="noopener noreferrer"
              className="chat-inline-link"
            >
              {part}
            </a>
          );
        }
      } catch {
        // Fall through to plain text if malformed URL
      }
    }
    return <span key={`${idx}-${part.slice(0, 16)}`}>{part}</span>;
  });
}

function formatTypingSummary(typingUsers: TypingUser[]): string {
  if (typingUsers.length === 0) return "";
  if (typingUsers.length === 1) return `${typingUsers[0].full_name} is typing…`;
  if (typingUsers.length === 2) return `${typingUsers[0].full_name} and ${typingUsers[1].full_name} are typing…`;
  return `${typingUsers.length} members are typing…`;
}

export function ChatThread({
  scope,
  targetId,
  currentUserId,
  currentUserRole,
  messages,
  isLoading,
  isError,
  onRetry,
  hasOlder,
  isLoadingOlder,
  onLoadOlder,
  otherLastReadAt,
  onlineUserIds,
  typingUsers,
  connectionState,
  disabledBanner,
  placeholder = "Write a message…",
  onSend,
  onEdit,
  onDelete,
  onTypingChange,
}: Readonly<{
  scope: "community" | "dm";
  targetId: string;
  currentUserId: string;
  currentUserRole: "member" | "moderator" | "admin";
  messages: ChatMessage[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  onLoadOlder: () => void;
  otherLastReadAt?: string;
  onlineUserIds: Set<string>;
  typingUsers: TypingUser[];
  connectionState: ConnectionState;
  disabledBanner?: React.ReactNode;
  placeholder?: string;
  onSend: (input: ChatMessageInput) => Promise<void>;
  onEdit: (messageId: string, body: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
}>) {
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<ChatAttachmentUpload | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  const scrollerRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isNearBottomRef = useRef(true);
  const prevTargetRef = useRef<string>("");
  const prevCountRef = useRef<number>(0);

  const canModerate = currentUserRole === "admin" || currentUserRole === "moderator";

  // Smart auto-scroll when entering room or receiving new messages near bottom
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || isLoading) return;
    const roomKey = `${scope}:${targetId}`;
    const roomChanged = prevTargetRef.current !== roomKey;
    const countIncreased = messages.length > prevCountRef.current;

    if (roomChanged || (countIncreased && isNearBottomRef.current)) {
      el.scrollTop = el.scrollHeight;
      setShowJumpToLatest(false);
    } else if (countIncreased && !isNearBottomRef.current) {
      setShowJumpToLatest(true);
    }
    prevTargetRef.current = roomKey;
    prevCountRef.current = messages.length;
  }, [isLoading, messages.length, scope, targetId]);

  function handleScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) setShowJumpToLatest(false);
  }

  function jumpToLatest() {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setShowJumpToLatest(false);
  }

  async function handleFileUpload(file: File) {
    setUploadingFile(true);
    try {
      const uploaded = await uploadChatAttachment(scope, targetId, file);
      setPendingAttachment(uploaded);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not upload attachment.");
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length > 0 && !pendingAttachment && !uploadingFile) {
      event.preventDefault();
      void handleFileUpload(files[0]);
    }
  }

  async function submitMessage() {
    const trimmed = draft.trim();
    if ((!trimmed && !pendingAttachment) || sending || uploadingFile) return;
    setSending(true);
    onTypingChange(false);
    try {
      await onSend({
        body: trimmed,
        reply_to_id: replyingTo?.id,
        ...(pendingAttachment
          ? {
              attachment_path: pendingAttachment.attachment_path,
              attachment_name: pendingAttachment.attachment_name,
              attachment_mime: pendingAttachment.attachment_mime as ChatMessageInput["attachment_mime"],
              attachment_size: pendingAttachment.attachment_size,
            }
          : {}),
      });
      setDraft("");
      setReplyingTo(null);
      setPendingAttachment(null);
      isNearBottomRef.current = true;
      window.requestAnimationFrame(() => {
        const el = scrollerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitMessage();
    }
  }

  async function saveEdit(messageId: string) {
    const trimmed = editDraft.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    try {
      await onEdit(messageId, trimmed);
      setEditingId(null);
      setEditDraft("");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not update message.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDelete(messageId: string) {
    if (deletingId) return;
    setDeletingId(messageId);
    try {
      await onDelete(messageId);
      setConfirmDeleteId(null);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not delete message.");
    } finally {
      setDeletingId(null);
    }
  }

  async function openAttachment(msg: ChatMessage) {
    const existing = msg.attachment_url ?? resolvedUrls[msg.id];
    if (existing) {
      window.open(existing, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const { url } = await getChatAttachmentUrl(scope, msg.id);
      setResolvedUrls((prev) => ({ ...prev, [msg.id]: url }));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not load attachment link.");
    }
  }

  const typingText = useMemo(() => formatTypingSummary(typingUsers), [typingUsers]);

  return (
    <div className="chat-thread-shell">
      <div className="chat-status-strip">
        <span
          className={cn(
            "chat-connection-pill",
            connectionState === "connected" && "chat-connection-live",
            connectionState === "reconnecting" && "chat-connection-warn",
          )}
        >
          <span className="chat-connection-dot" aria-hidden="true" />
          {connectionState === "connected"
            ? "Live WebSocket"
            : connectionState === "reconnecting"
              ? "Reconnecting…"
              : "Connecting…"}
        </span>
      </div>

      <div
        ref={scrollerRef}
        className="chat-messages-scroll"
        onScroll={handleScroll}
        role="log"
        aria-label="Chat message history"
        aria-live="off"
      >
        {hasOlder && (
          <div className="chat-load-older">
            <Button type="button" size="sm" variant="outline" disabled={isLoadingOlder} onClick={onLoadOlder}>
              {isLoadingOlder ? "Loading older messages…" : "Load older messages"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <LoadingState label="Loading messages" />
        ) : isError ? (
          <RetryState title="We couldn’t load messages" onRetry={onRetry} />
        ) : messages.length === 0 ? (
          <EmptyState
            title="Start the conversation"
            message="Say hello, share a resource, or ask something — messages update in real time."
          />
        ) : (
          <ol className="chat-message-list">
            {messages.map((msg, index) => {
              const prev = index > 0 ? messages[index - 1] : null;
              const currentDay = formatLocalDate(msg.created_at, "yyyy-MM-dd");
              const prevDay = prev ? formatLocalDate(prev.created_at, "yyyy-MM-dd") : null;
              const showDateDivider = currentDay !== prevDay;
              const isOwn = msg.sender_id === currentUserId;
              const isDeleted = Boolean(msg.deleted_at);
              const withinThreeMin =
                prev !== null &&
                !showDateDivider &&
                prev.sender_id === msg.sender_id &&
                !msg.reply_to &&
                Date.parse(msg.created_at) - Date.parse(prev.created_at) < 3 * 60 * 1000;

              const senderName = msg.sender.full_name || "PEC member";
              const senderHref = `/user/${encodeURIComponent(msg.sender.username || msg.sender_id)}`;
              const isOnline = onlineUserIds.has(msg.sender_id);
              const attachmentUrl = msg.attachment_url ?? resolvedUrls[msg.id] ?? null;
              const isImageAttachment = Boolean(msg.attachment_mime?.startsWith("image/"));
              const canDelete = !isDeleted && (isOwn || (scope === "community" && canModerate));
              const isSeenByPeer =
                scope === "dm" &&
                isOwn &&
                !isDeleted &&
                Boolean(otherLastReadAt) &&
                Date.parse(msg.created_at) <= Date.parse(otherLastReadAt!);

              return (
                <li key={msg.id} className={cn("chat-message-item", isOwn && "chat-message-own", withinThreeMin && "chat-message-grouped")}>
                  {showDateDivider && (
                    <div className="chat-date-divider" role="separator">
                      <span>{dateHeadingLabel(msg.created_at)}</span>
                    </div>
                  )}

                  <div className="chat-message-row">
                    {!withinThreeMin ? (
                      <Link href={senderHref} className="chat-message-avatar" aria-label={`View ${senderName} profile`}>
                        <span className="avatar-presence-wrap">
                          <MemberAvatar src={msg.sender.avatar_url} name={senderName} size={34} />
                          {isOnline && <span className="presence-dot" aria-hidden="true" />}
                        </span>
                      </Link>
                    ) : (
                      <span className="chat-avatar-spacer" aria-hidden="true" />
                    )}

                    <div className="chat-bubble-wrap">
                      {!withinThreeMin && (
                        <div className="chat-message-header">
                          <Link href={senderHref} className="chat-sender-name">
                            {isOwn ? "You" : senderName}
                          </Link>
                          <time dateTime={msg.created_at} className="chat-timestamp">
                            {formatLocalDate(msg.created_at, "h:mm a")}
                          </time>
                        </div>
                      )}

                      <div className={cn("chat-bubble", isOwn && "chat-bubble-own", isDeleted && "chat-bubble-deleted")}>
                        {msg.reply_to && !isDeleted && (
                          <div className="chat-reply-quote">
                            <strong>{msg.reply_to.sender_name}</strong>
                            <span>
                              {msg.reply_to.deleted_at
                                ? "Original message deleted"
                                : msg.reply_to.body || `[Attachment] ${msg.reply_to.attachment_name ?? "File"}`}
                            </span>
                          </div>
                        )}

                        {isDeleted ? (
                          <p className="chat-deleted-copy">This message was deleted.</p>
                        ) : editingId === msg.id ? (
                          <form
                            className="chat-inline-edit"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void saveEdit(msg.id);
                            }}
                          >
                            <label htmlFor={`edit-msg-${msg.id}`} className="sr-only">
                              Edit message
                            </label>
                            <textarea
                              id={`edit-msg-${msg.id}`}
                              className="field-control chat-edit-input"
                              rows={2}
                              maxLength={4000}
                              autoFocus
                              value={editDraft}
                              onChange={(event) => setEditDraft(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  setEditingId(null);
                                  setEditDraft("");
                                }
                              }}
                            />
                            <div className="chat-inline-edit-actions">
                              <Button type="submit" size="sm" disabled={savingEdit || !editDraft.trim()}>
                                {savingEdit ? "Saving…" : "Save"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <>
                            {msg.body && <p className="chat-body-text">{renderSafeBody(msg.body)}</p>}

                            {msg.attachment_path && (
                              <div className="chat-attachment-block">
                                {isImageAttachment && attachmentUrl ? (
                                  <a
                                    href={attachmentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="chat-image-link"
                                    aria-label={`Open image attachment ${msg.attachment_name || "image"}`}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={attachmentUrl}
                                      alt={msg.attachment_name || "Shared chat image"}
                                      loading="lazy"
                                      className="chat-image-preview"
                                    />
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    className="chat-file-chip"
                                    onClick={() => void openAttachment(msg)}
                                  >
                                    <FileText size={16} aria-hidden="true" />
                                    <span className="chat-file-meta">
                                      <strong>{msg.attachment_name || "Attachment"}</strong>
                                      <small>{formatFileSize(msg.attachment_size)}</small>
                                    </span>
                                    <Download size={14} aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="chat-bubble-meta">
                              {withinThreeMin && (
                                <time dateTime={msg.created_at}>{formatLocalDate(msg.created_at, "h:mm a")}</time>
                              )}
                              {msg.edited_at && <span>edited</span>}
                              {scope === "dm" && isOwn && (
                                <span
                                  className={cn("chat-read-receipt", isSeenByPeer && "chat-read-seen")}
                                  aria-label={isSeenByPeer ? "Seen" : "Sent"}
                                  title={isSeenByPeer ? "Seen" : "Sent"}
                                >
                                  {isSeenByPeer ? <CheckCheck size={13} /> : <Check size={13} />}
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>

                      {!isDeleted && editingId !== msg.id && (
                        <div className="chat-message-actions" role="group" aria-label={`Actions for message from ${senderName}`}>
                          {!disabledBanner && (
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Reply to ${senderName}`}
                              title="Reply"
                              onClick={() => {
                                setReplyingTo(msg);
                                composerRef.current?.focus();
                              }}
                            >
                              <CornerUpLeft size={14} aria-hidden="true" />
                            </Button>
                          )}
                          {isOwn && msg.body && (
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Edit message"
                              title="Edit"
                              onClick={() => {
                                setEditingId(msg.id);
                                setEditDraft(msg.body);
                                setConfirmDeleteId(null);
                              }}
                            >
                              <Pencil size={14} aria-hidden="true" />
                            </Button>
                          )}
                          {canDelete && (
                            confirmDeleteId === msg.id ? (
                              <span className="chat-delete-confirm">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={deletingId === msg.id}
                                  onClick={() => void confirmDelete(msg.id)}
                                >
                                  {deletingId === msg.id ? "Deleting…" : "Confirm"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </Button>
                              </span>
                            ) : (
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                aria-label="Delete message"
                                title="Delete"
                                onClick={() => setConfirmDeleteId(msg.id)}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </Button>
                            )
                          )}
                          {!isOwn && (
                            <ReportDialog
                              targetType={scope === "community" ? "community_message" : "dm_message"}
                              targetId={msg.id}
                              iconOnly
                              ariaLabel={`Report message from ${senderName}`}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {showJumpToLatest && (
          <Button type="button" size="sm" className="chat-jump-latest" onClick={jumpToLatest}>
            <ArrowDown size={14} /> Latest messages
          </Button>
        )}
      </div>

      <div className="chat-typing-bar" aria-live="polite">
        {typingText && <span>{typingText}</span>}
      </div>

      {disabledBanner ? (
        <div className="chat-disabled-banner">{disabledBanner}</div>
      ) : (
        <form
          className="chat-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void submitMessage();
          }}
        >
          {replyingTo && (
            <div className="chat-composer-reply">
              <div>
                <small>Replying to {replyingTo.sender.full_name || "PEC member"}</small>
                <span>{replyingTo.body || `[Attachment] ${replyingTo.attachment_name ?? "File"}`}</span>
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Cancel reply"
                onClick={() => setReplyingTo(null)}
              >
                <X size={14} />
              </Button>
            </div>
          )}

          {pendingAttachment && (
            <div className="chat-composer-attachment">
              {pendingAttachment.preview_url && pendingAttachment.attachment_mime.startsWith("image/") ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={pendingAttachment.preview_url} alt={pendingAttachment.attachment_name} className="chat-pending-thumb" />
              ) : (
                <FileText size={16} aria-hidden="true" />
              )}
              <div className="chat-file-meta">
                <strong>{pendingAttachment.attachment_name}</strong>
                <small>{formatFileSize(pendingAttachment.attachment_size)}</small>
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Remove attachment"
                onClick={() => setPendingAttachment(null)}
              >
                <X size={14} />
              </Button>
            </div>
          )}

          <div className="chat-composer-row">
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              id={`chat-file-${scope}-${targetId}`}
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,.docx"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFileUpload(file);
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={uploadingFile || sending}
              aria-label="Attach image or file"
              title="Attach image or file (max 10 MB)"
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingFile ? <Loader2 size={17} className="animate-spin" /> : <Paperclip size={17} />}
            </Button>

            <label htmlFor={`chat-input-${scope}-${targetId}`} className="sr-only">
              Message input
            </label>
            <textarea
              ref={composerRef}
              id={`chat-input-${scope}-${targetId}`}
              className="chat-composer-input"
              rows={1}
              maxLength={4000}
              placeholder={placeholder}
              value={draft}
              onPaste={handlePaste}
              onKeyDown={handleComposerKeyDown}
              onChange={(event) => {
                const value = event.target.value;
                setDraft(value);
                onTypingChange(value.trim().length > 0);
              }}
              onBlur={() => onTypingChange(false)}
            />

            <Button
              type="submit"
              size="icon"
              disabled={sending || uploadingFile || (!draft.trim() && !pendingAttachment)}
              aria-label="Send message"
              title="Send message"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
