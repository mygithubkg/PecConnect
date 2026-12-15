"use client";

import Link from "next/link";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BriefcaseBusiness, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { ReportDialog } from "@/components/features/report-dialog";
import { listReferrals } from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";
import { getMyProfile } from "@/lib/api/auth";

export default function ReferralsPage() {
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [jobType, setJobType] = useState<"full_time" | "internship" | "">("");
  const referrals = useInfiniteQuery({
    queryKey: ["referrals", company, location, jobType],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listReferrals({
      company: company || undefined,
      location: location || undefined,
      job_type: jobType || undefined,
      cursor: pageParam,
    }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const items = referrals.data?.pages.flatMap((page) => page.items) ?? [];

  if (referrals.isLoading || profile.isLoading) return <LoadingState label="Loading referrals" />;
  if (referrals.isError || profile.isError) return <RetryState title="We couldn’t load referrals" onRetry={() => {
    void referrals.refetch();
    void profile.refetch();
  }} />;

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Help PEC members grow</span><h1>Referrals and jobs</h1><p>Explore opportunities shared by verified PEC alumni.</p></div>
        <span className="feature-heading-icon"><BriefcaseBusiness /></span>
      </header>
      <form className="directory-filters referral-filters card-surface" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setCompany(values.get("company")?.toString().trim() ?? "");
        setLocation(values.get("location")?.toString().trim() ?? "");
        const job = values.get("job_type")?.toString();
        setJobType(job === "full_time" || job === "internship" ? job : "");
      }}>
        <div className="directory-filter-grid">
          <label className="form-field"><span>Company</span><input className="field-control" name="company" defaultValue={company} /></label>
          <label className="form-field"><span>Location</span><input className="field-control" name="location" defaultValue={location} /></label>
          <label className="form-field"><span>Role type</span><select className="field-control" name="job_type" defaultValue={jobType}><option value="">All roles</option><option value="full_time">Full-time</option><option value="internship">Internship</option></select></label>
        </div>
        <div className="filter-actions"><Button type="submit"><Search /> Search referrals</Button><Button asChild variant="outline"><Link href="/referrals/create">Post an opportunity</Link></Button></div>
        <small className="form-help">Company, location, and role type are backend filters. Work mode and deadline filters are not available in the backend yet.</small>
      </form>
      <div className="feature-results-heading"><h2>Opportunities</h2><span>{items.length}{referrals.hasNextPage ? "+" : ""} results</span></div>
      {items.length === 0 ? <EmptyState title="No opportunities found" message="Try a different search or check back later." /> : (
        <div className="referral-list">
          {items.map((referral) => (
            <Card key={referral.id} className="referral-card">
              <CardContent>
                <div className="referral-card-head">
                  <div><span className="eyebrow">{referral.job_type === "internship" ? "Internship" : "Full-time"}</span><h3><Link href={`/referrals/${referral.id}`}>{referral.role_title}</Link></h3><p>{referral.company}</p></div>
                  <span className={`referral-status referral-status-${referral.status}`}>{referral.status.replaceAll("_", " ")}</span>
                </div>
                <p className="referral-description">{referral.description}</p>
                <div className="member-card-details">
                  {referral.location && <span><MapPin size={15} />{referral.location}</span>}
                  {referral.work_mode && <span>{referral.work_mode}</span>}
                  {referral.deadline && <span>Deadline {formatLocalDate(`${referral.deadline}T12:00:00Z`)}</span>}
                  {referral.slots_available !== null && <span>{referral.slots_available} slots</span>}
                </div>
                <div className="referral-card-actions">
                  <Button asChild><Link href={`/referrals/${referral.id}`}>View and apply</Link></Button>
                  {referral.author_id === profile.data?.id && <Button asChild variant="outline"><Link href={`/referrals/${referral.id}/applicants`}>Applicants</Link></Button>}
                  <ReportDialog targetType="referral" targetId={referral.id} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {referrals.hasNextPage && <Button className="load-more-button" variant="outline" onClick={() => void referrals.fetchNextPage()} disabled={referrals.isFetchingNextPage}>{referrals.isFetchingNextPage ? "Loading…" : "Load more opportunities"}</Button>}
      <Card><CardContent className="community-prompt"><span><strong>My applications</strong><p>The API doesn’t currently expose a list of your applications or their statuses.</p></span></CardContent></Card>
    </div>
  );
}
