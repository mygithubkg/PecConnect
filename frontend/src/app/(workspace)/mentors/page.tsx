"use client";

import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, CalendarClock, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { MemberCard } from "@/features/members/member-card";
import { listMembers } from "@/lib/api/workspace";

export default function MentorsPage() {
  const [branch, setBranch] = useState("");
  const [skill, setSkill] = useState("");
  const [company, setCompany] = useState("");
  const mentors = useInfiniteQuery({
    queryKey: ["mentors", branch, skill, company],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listMembers({
      open_to_mentoring: "true",
      exclude_self: "true",
      branch: branch || undefined,
      skill: skill || undefined,
      company: company || undefined,
      cursor: pageParam,
    }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const items = mentors.data?.pages.flatMap((page) => page.items) ?? [];

  if (mentors.isLoading) return <LoadingState label="Loading mentors" />;
  if (mentors.isError) return <RetryState title="We couldn’t load mentors" onRetry={() => void mentors.refetch()} />;

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Learn from PEC alumni</span><h1>Mentors</h1><p>Connect with verified members who are open to mentoring.</p></div>
        <span className="feature-heading-icon"><CalendarClock /></span>
      </header>
      <form className="directory-filters mentor-filters card-surface" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setBranch(values.get("branch")?.toString().trim() ?? "");
        setSkill(values.get("skill")?.toString().trim() ?? "");
        setCompany(values.get("company")?.toString().trim() ?? "");
      }}>
        <div className="directory-filter-grid">
          <label className="form-field"><span>Branch</span><input className="field-control" name="branch" defaultValue={branch} /></label>
          <label className="form-field"><span>Skill</span><input className="field-control" name="skill" defaultValue={skill} /></label>
          <label className="form-field"><span>Company</span><input className="field-control" name="company" defaultValue={company} /></label>
        </div>
        <div className="filter-actions"><Button type="submit"><Search /> Find mentors</Button><Button asChild variant="outline"><Link href="/mentors/sessions">My sessions <ArrowRight /></Link></Button><Button asChild variant="outline"><Link href="/mentors/manage">Manage my mentoring profile <ArrowRight /></Link></Button></div>
      </form>
      <div className="feature-results-heading"><h2>Available mentors</h2><span>{items.length}{mentors.hasNextPage ? "+" : ""} found</span></div>
      {items.length === 0 ? (
        <EmptyState title="No mentors match yet" message="Try a different filter, or check back as more PEC members open up mentoring." />
      ) : <div className="member-grid">{items.map((member) => <MemberCard key={member.id} member={member} />)}</div>}
      {mentors.hasNextPage && <Button className="load-more-button" variant="outline" onClick={() => void mentors.fetchNextPage()} disabled={mentors.isFetchingNextPage}>{mentors.isFetchingNextPage ? "Loading…" : "Load more mentors"}</Button>}
      <p className="form-help">My sessions and incoming booking requests are not available because the backend has no booking-list endpoint yet.</p>
    </div>
  );
}
