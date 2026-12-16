"use client";

import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpenText, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { listIntroductions } from "@/lib/api/workspace";
import { memberProfileHref } from "@/lib/username";

function initials(name: string | null) {
  return name?.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

export default function IntroductionsPage() {
  const introductions = useInfiniteQuery({
    queryKey: ["introductions"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listIntroductions({ limit: 30, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const members = introductions.data?.pages.flatMap((page) => page.items) ?? [];

  if (introductions.isLoading) return <LoadingState label="Loading member introductions" />;
  if (introductions.isError) return <RetryState title="We couldn’t load introductions" onRetry={() => void introductions.refetch()} />;

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Meet your community</span><h1>Introductions</h1><p>Get to know the PEC members who are sharing their story.</p></div>
        <span className="feature-heading-icon"><BookOpenText /></span>
      </header>
      {members.length === 0 ? (
        <EmptyState title="No introductions yet" message="When members choose to share an introduction, it will appear here." />
      ) : (
        <div className="introduction-list">
          {members.map((member) => (
            <article key={member.id} className="introduction-card card-surface">
              <div className="member-card-top">
                <span className="avatar-large" aria-hidden="true">{initials(member.full_name)}</span>
                <div className="member-card-identity">
                  <Link href={memberProfileHref(member)} className="member-name">{member.full_name || "PEC member"}</Link>
                  <p>{member.headline || `${member.member_type === "student" ? "Student" : "Alumnus"}${member.branch ? ` · ${member.branch}` : ""}`}</p>
                </div>
              </div>
              {member.bio && <p className="introduction-bio">{member.bio}</p>}
              <div className="member-card-details">
                {member.graduation_year && <span>Class of {member.graduation_year}</span>}
                {member.current_company && <span>{member.current_company}</span>}
                {member.city && <span><MapPin size={15} />{member.city}</span>}
              </div>
              <Button asChild variant="outline"><Link href={memberProfileHref(member)}>View profile <ArrowRight /></Link></Button>
            </article>
          ))}
        </div>
      )}
      {introductions.hasNextPage && (
        <Button className="load-more-button" variant="outline" onClick={() => void introductions.fetchNextPage()} disabled={introductions.isFetchingNextPage}>
          {introductions.isFetchingNextPage ? "Loading…" : "Load more introductions"}
        </Button>
      )}
      <p className="form-help">Direct “say hi” messages are not available in the backend yet. You can open a member’s profile to learn more.</p>
    </div>
  );
}
