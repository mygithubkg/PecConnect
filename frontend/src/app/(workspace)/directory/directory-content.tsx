"use client";

import { Suspense, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Search, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { MemberCard } from "@/features/members/member-card";
import { listMembers } from "@/lib/api/workspace";

function memberType(value: string | null): "student" | "alumni" | undefined {
  return value === "student" || value === "alumni" ? value : undefined;
}

function alumniCategory(value: string | null): "recent_alumni" | "established_alumni" | "entrepreneur" | undefined {
  return value === "recent_alumni" || value === "established_alumni" || value === "entrepreneur" ? value : undefined;
}

function booleanFilter(value: string | null): "true" | "false" | undefined {
  return value === "true" || value === "false" ? value : undefined;
}

function DirectoryResults() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = useMemo(() => ({
    q: searchParams.get("q") || undefined,
    member_type: memberType(searchParams.get("member_type")),
    alumni_category: alumniCategory(searchParams.get("alumni_category")),
    branch: searchParams.get("branch") || undefined,
    graduation_year: Number(searchParams.get("graduation_year")) || undefined,
    company: searchParams.get("company") || undefined,
    industry: searchParams.get("industry") || undefined,
    skill: searchParams.get("skill") || undefined,
    open_to_mentoring: booleanFilter(searchParams.get("open_to_mentoring")),
    open_to_referrals: booleanFilter(searchParams.get("open_to_referrals")),
    open_to_chat: booleanFilter(searchParams.get("open_to_chat")),
  }), [searchParams]);
  const directory = useInfiniteQuery({
    queryKey: ["directory", query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listMembers({ ...query, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const members = directory.data?.pages.flatMap((page) => page.items) ?? [];

  function applyFilters(formData: FormData) {
    const params = new URLSearchParams();
    formData.forEach((value, key) => {
      const text = value.toString().trim();
      if (text) params.set(key, text);
    });
    router.replace(params.size ? `${pathname}?${params.toString()}` : pathname);
  }

  if (directory.isLoading) return <LoadingState label="Loading the member directory" />;
  if (directory.isError) return <RetryState title="We couldn’t load the member directory" onRetry={() => void directory.refetch()} />;

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Verified PEC members</span><h1>Member directory</h1><p>Find students and alumni by branch, batch, skills, and more.</p></div>
        <span className="feature-heading-icon"><UsersRound /></span>
      </header>
      <form className="directory-filters card-surface" onSubmit={(event) => {
        event.preventDefault();
        applyFilters(new FormData(event.currentTarget));
      }}>
        <label className="directory-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search members</span>
          <input name="q" placeholder="Search names, skills, or interests" defaultValue={searchParams.get("q") ?? ""} />
        </label>
        <div className="directory-filter-grid">
          <label className="form-field"><span>Member type</span>
            <select className="field-control" name="member_type" defaultValue={searchParams.get("member_type") ?? ""}>
              <option value="">All members</option><option value="student">Students</option><option value="alumni">Alumni</option>
            </select>
          </label>
          <label className="form-field"><span>Branch</span><input className="field-control" name="branch" defaultValue={searchParams.get("branch") ?? ""} /></label>
          <label className="form-field"><span>Graduation year</span><input className="field-control" type="number" min="1950" max="2100" name="graduation_year" defaultValue={searchParams.get("graduation_year") ?? ""} /></label>
          <label className="form-field"><span>Company</span><input className="field-control" name="company" defaultValue={searchParams.get("company") ?? ""} /></label>
          <label className="form-field"><span>Industry</span><input className="field-control" name="industry" defaultValue={searchParams.get("industry") ?? ""} /></label>
          <label className="form-field"><span>Skill</span><input className="field-control" name="skill" defaultValue={searchParams.get("skill") ?? ""} /></label>
          <label className="form-field"><span>Alumni category</span>
            <select className="field-control" name="alumni_category" defaultValue={searchParams.get("alumni_category") ?? ""}>
              <option value="">Any</option><option value="recent_alumni">Recent alumni</option><option value="established_alumni">Established alumni</option><option value="entrepreneur">Entrepreneurs</option>
            </select>
          </label>
          <label className="form-field"><span>Open to mentoring</span>
            <select className="field-control" name="open_to_mentoring" defaultValue={searchParams.get("open_to_mentoring") ?? ""}>
              <option value="">Any</option><option value="true">Yes</option><option value="false">No</option>
            </select>
          </label>
          <label className="form-field"><span>Open to referrals</span>
            <select className="field-control" name="open_to_referrals" defaultValue={searchParams.get("open_to_referrals") ?? ""}>
              <option value="">Any</option><option value="true">Yes</option><option value="false">No</option>
            </select>
          </label>
          <label className="form-field"><span>Open to chat</span>
            <select className="field-control" name="open_to_chat" defaultValue={searchParams.get("open_to_chat") ?? ""}>
              <option value="">Any</option><option value="true">Yes</option><option value="false">No</option>
            </select>
          </label>
        </div>
        <div className="filter-actions">
          <Button type="submit"><Search /> Search members</Button>
          <Button type="button" variant="ghost" onClick={() => router.replace(pathname)}>Clear filters</Button>
        </div>
      </form>

      <div className="feature-results-heading"><h2>Members</h2><span>{members.length}{directory.hasNextPage ? "+" : ""} results</span></div>
      {members.length === 0 ? (
        <EmptyState title="No members found" message="Try a different search or remove some filters." />
      ) : (
        <div className="member-grid">{members.map((member) => <MemberCard key={member.id} member={member} />)}</div>
      )}
      {directory.hasNextPage && (
        <Button className="load-more-button" variant="outline" onClick={() => void directory.fetchNextPage()} disabled={directory.isFetchingNextPage}>
          {directory.isFetchingNextPage ? "Loading…" : <>Load more members <ArrowRight /></>}
        </Button>
      )}
    </div>
  );
}

export default function DirectoryContent() {
  return <Suspense fallback={<LoadingState label="Loading directory filters" />}><DirectoryResults /></Suspense>;
}
