import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatThread } from "./chat-thread";
import type { ChatMessage } from "@/lib/api/models";

afterEach(() => {
  cleanup();
});

const baseTime = "2026-12-17T10:00:00.000Z";
const peerTime = "2026-12-17T10:05:00.000Z";

const sampleMessages: ChatMessage[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    community_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sender_id: "user-self",
    reply_to_id: null,
    body: "Hello PEC! Check https://pec.ac.in for updates",
    attachment_path: null,
    attachment_name: null,
    attachment_mime: null,
    attachment_size: null,
    attachment_url: null,
    status: "visible",
    edited_at: null,
    deleted_at: null,
    created_at: baseTime,
    updated_at: baseTime,
    sender: {
      id: "user-self",
      username: "self-user",
      full_name: "Self Member",
      avatar_url: null,
      headline: "Student",
      member_type: "student",
    },
    reply_to: null,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    community_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sender_id: "user-peer",
    reply_to_id: null,
    body: "Thanks for sharing!",
    attachment_path: null,
    attachment_name: null,
    attachment_mime: null,
    attachment_size: null,
    attachment_url: null,
    status: "visible",
    edited_at: null,
    deleted_at: null,
    created_at: peerTime,
    updated_at: peerTime,
    sender: {
      id: "user-peer",
      username: "priya-sharma",
      full_name: "Priya Sharma",
      avatar_url: null,
      headline: "Alumna",
      member_type: "alumni",
    },
    reply_to: null,
  },
];

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("ChatThread", () => {
  it("renders messages, safe links, read receipts, typing status, and supports reply/send", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const onEdit = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onTypingChange = vi.fn();

    renderWithQuery(
      <ChatThread
        scope="dm"
        targetId="conv-1"
        currentUserId="user-self"
        currentUserRole="member"
        messages={sampleMessages}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        hasOlder={false}
        isLoadingOlder={false}
        onLoadOlder={vi.fn()}
        otherLastReadAt="2026-12-17T10:02:00.000Z"
        onlineUserIds={new Set(["user-peer"])}
        typingUsers={[{ user_id: "user-peer", full_name: "Priya Sharma" }]}
        connectionState="connected"
        onSend={onSend}
        onEdit={onEdit}
        onDelete={onDelete}
        onTypingChange={onTypingChange}
      />,
    );

    expect(screen.getByText("Live WebSocket")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://pec.ac.in" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByLabelText("Seen")).toBeInTheDocument();
    expect(screen.getByText("Priya Sharma is typing…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Report message from Priya Sharma" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reply to Priya Sharma" }));
    expect(screen.getByText("Replying to Priya Sharma")).toBeInTheDocument();

    const input = screen.getByLabelText("Message input");
    fireEvent.change(input, { target: { value: "See you at PEC!" } });
    expect(onTypingChange).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith({
        body: "See you at PEC!",
        reply_to_id: "22222222-2222-4222-8222-222222222222",
      });
    });
  });

  it("supports inline editing and confirmed deletion of own messages", async () => {
    const onEdit = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);

    renderWithQuery(
      <ChatThread
        scope="community"
        targetId="comm-1"
        currentUserId="user-self"
        currentUserRole="member"
        messages={[sampleMessages[0]]}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        hasOlder={false}
        isLoadingOlder={false}
        onLoadOlder={vi.fn()}
        onlineUserIds={new Set()}
        typingUsers={[]}
        connectionState="connected"
        onSend={vi.fn()}
        onEdit={onEdit}
        onDelete={onDelete}
        onTypingChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
    const editBox = screen.getByLabelText("Edit message");
    fireEvent.change(editBox, { target: { value: "Edited message text" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(onEdit).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", "Edited message text");
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete message" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    });
  });
});
