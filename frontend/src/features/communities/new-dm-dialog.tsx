"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquarePlus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { listMembers } from "@/lib/api/workspace";

export function NewDmDialog({
  onlineUserIds,
  isPending,
  onSelectMember,
  triggerLabel = "New message",
}: Readonly<{
  onlineUserIds: Set<string>;
  isPending: boolean;
  onSelectMember: (memberId: string) => void;
  triggerLabel?: string;
}>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const trimmed = search.trim();

  const members = useQuery({
    queryKey: ["dm-member-picker", trimmed],
    queryFn: () => listMembers({ q: trimmed || undefined, exclude_self: "true", limit: 20 }),
    enabled: open,
    staleTime: 20_000,
  });

  const items = members.data?.items ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="new-dm-trigger">
          <MessageSquarePlus size={15} />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="dm-picker-dialog">
        <DialogHeader>
          <DialogTitle>Start a personal message</DialogTitle>
          <DialogDescription>
            Search any verified PEC student or alumnus to begin a direct conversation.
          </DialogDescription>
        </DialogHeader>
        <label className="chat-picker-search" htmlFor="dm-member-search-input">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search verified PEC members</span>
          <input
            id="dm-member-search-input"
            type="search"
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, branch, or company…"
          />
        </label>
        <div className="dm-picker-results">
          {members.isLoading ? (
            <LoadingState label="Finding members" />
          ) : items.length === 0 ? (
            <EmptyState title="No matching members" message="Try searching by first name, branch, or company." />
          ) : (
            <ul className="dm-picker-list">
              {items.map((member) => {
                const isOnline = onlineUserIds.has(member.id);
                const subtitle = [
                  member.member_type === "student" ? "Student" : "Alumnus",
                  member.branch,
                  member.graduation_year ? `Class of ${member.graduation_year}` : null,
                  member.current_company,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <li key={member.id} className="dm-picker-item">
                    <div className="dm-picker-person">
                      <span className="avatar-presence-wrap">
                        <MemberAvatar src={member.avatar_url} name={member.full_name} size={36} />
                        {isOnline && <span className="presence-dot" aria-label="Online" />}
                      </span>
                      <div className="dm-picker-meta">
                        <strong>{member.full_name || "PEC member"}</strong>
                        <span>{subtitle || member.headline || "Verified PEC member"}</span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isPending}
                      aria-label={`Message ${member.full_name || "PEC member"}`}
                      onClick={() => {
                        onSelectMember(member.id);
                        setOpen(false);
                      }}
                    >
                      Message
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
