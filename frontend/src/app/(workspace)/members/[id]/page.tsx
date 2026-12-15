"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Award, ArrowLeft, BriefcaseBusiness, MapPin, ShieldCheck, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ReportDialog } from "@/components/features/report-dialog";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMember, getMemberRecognition, getMemberSharedContext } from "@/lib/api/workspace";

function initials(name: string | null) {
  return name?.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

export default function MemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  const member = useQuery({ queryKey: ["members", id], queryFn: () => getMember(id), enabled: Boolean(id) });
  const recognition = useQuery({ queryKey: ["members", id, "recognition"], queryFn: () => getMemberRecognition(id), enabled: Boolean(id) });
  const sharedContext = useQuery({ queryKey: ["members", id, "shared-context"], queryFn: () => getMemberSharedContext(id), enabled: Boolean(id) });

  if (member.isLoading) return <LoadingState label="Loading member profile" />;
  if (member.isError) return <RetryState title="We couldn’t load this profile" onRetry={() => void member.refetch()} />;
  if (!member.data) return <EmptyState title="Member not found" message="This profile may no longer be available." />;

  const person = member.data;
  return (
    <div className="feature-page member-profile-page">
      <Button asChild variant="ghost" className="back-link"><Link href="/directory"><ArrowLeft /> Back to directory</Link></Button>
      <Card className="member-profile-card">
        <CardContent>
          <div className="member-profile-heading">
            <span className="avatar-profile" aria-hidden="true">{initials(person.full_name)}</span>
            <div>
              <span className="eyebrow"><ShieldCheck size={14} /> Verified PEC member</span>
              <h1>{person.full_name || "PEC member"}</h1>
              <p>{person.headline || `${person.member_type === "student" ? "Student" : "Alumnus"}${person.branch ? ` · ${person.branch}` : ""}`}</p>
            </div>
          </div>
          <div className="profile-facts">
            {person.current_company && <span><BriefcaseBusiness size={16} />{person.current_role ? `${person.current_role} · ` : ""}{person.current_company}</span>}
            {person.city && <span><MapPin size={16} />{person.city}</span>}
            {person.branch && <span>{person.degree || "PEC"} · {person.branch}</span>}
            {person.graduation_year && <span>Class of {person.graduation_year}</span>}
            {person.current_year && <span>Year {person.current_year} student</span>}
          </div>
          {person.bio && <section className="member-profile-section"><h2>About</h2><p>{person.bio}</p></section>}
          {person.skills.length > 0 && (
            <section className="member-profile-section">
              <h2>Skills</h2>
              <div className="member-tags">{person.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
            </section>
          )}
          {person.linkedin_url && <a className="profile-external-link" href={person.linkedin_url} target="_blank" rel="noreferrer">LinkedIn profile</a>}
          <section className="member-profile-section phase-two-profile-panel">
            <h2><UsersRound size={19} /> Your shared PEC context</h2>
            {sharedContext.isLoading ? <p className="form-help">Finding shared context…</p> : sharedContext.isError ? (
              <RetryState title="Couldn’t load shared context" onRetry={() => void sharedContext.refetch()} />
            ) : (
              <div className="warm-intro-list">
                {sharedContext.data?.same_branch && <span>Same branch: {person.branch}</span>}
                {sharedContext.data?.same_batch && person.graduation_year && <span>Same graduation batch: {person.graduation_year}</span>}
                {sharedContext.data?.shared_communities.map((community) => <span key={community.id}>Both members of {community.name}</span>)}
                {!sharedContext.data?.same_branch && !sharedContext.data?.same_batch && !sharedContext.data?.shared_communities.length && <p className="form-help">No shared branch, batch, or community context to show yet.</p>}
              </div>
            )}
          </section>
          <section className="member-profile-section phase-two-profile-panel">
            <h2><Award size={19} /> Community recognition</h2>
            {recognition.isLoading ? <p className="form-help">Loading recognition…</p> : recognition.isError ? (
              <RetryState title="Couldn’t load badges" onRetry={() => void recognition.refetch()} />
            ) : (
              <>
                <p className="reputation-score">{recognition.data?.reputation_points ?? 0}<span> reputation points</span></p>
                {recognition.data?.badges.length ? <div className="badge-list">{recognition.data.badges.map((badge) => <span className="recognition-badge" key={badge.code}><Award size={16} /><span><strong>{badge.title}</strong><small>{badge.description}</small></span></span>)}</div> : <p className="form-help">Badges earned through community contributions will appear here.</p>}
              </>
            )}
          </section>
          <div className="member-card-flags">
            {person.open_to_mentoring && <span>Open to mentoring</span>}
            {person.open_to_referrals && <span>Open to referrals</span>}
            {person.open_to_chat && <span>Open to chat</span>}
          </div>
          <div className="profile-actions">
            {person.open_to_mentoring && <Button asChild><Link href="/mentors">Explore mentoring</Link></Button>}
            {person.open_to_chat && <Button variant="outline" disabled title="Direct chat requests are not supported by the backend yet">Request a chat</Button>}
            <ReportDialog targetType="user" targetId={person.id} />
          </div>
          {person.open_to_chat && <small className="form-help">Direct chat requests are not available yet. We’ll enable this action when the backend supports it.</small>}
        </CardContent>
      </Card>
    </div>
  );
}
