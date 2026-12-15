"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, BookOpenCheck, BriefcaseBusiness, CalendarClock, CalendarDays, FileCheck2, Lightbulb, MessageCircleQuestion, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { MemberCard } from "@/features/members/member-card";
import { getMyProfile } from "@/lib/api/auth";
import { listEvents, listMembers, listPosts, listReferrals } from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";

export default function HomePage() {
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const questions = useQuery({ queryKey: ["home", "questions"], queryFn: () => listPosts({ sort: "new", limit: 4 }) });
  const mentors = useQuery({ queryKey: ["home", "mentors"], queryFn: () => listMembers({ open_to_mentoring: "true", limit: 3 }) });
  const referrals = useQuery({ queryKey: ["home", "referrals"], queryFn: () => listReferrals({ limit: 3 }) });
  const events = useQuery({ queryKey: ["home", "events"], queryFn: () => listEvents({ limit: 3 }) });

  if (profile.isLoading) return <LoadingState label="Loading your PEC Connect home" />;
  if (profile.isError) return <RetryState title="We couldn’t load your home page" onRetry={() => void profile.refetch()} />;
  const firstName = profile.data?.full_name?.trim().split(/\s+/)[0] || "there";

  return (
    <div className="home-page feature-page">
      <header className="home-welcome card-surface">
        <div>
          <span className="eyebrow">PEC Connect · Your network, closer</span>
          <h1>Welcome, {firstName}.</h1>
          <p>Find your people, share what you know, and keep building together.</p>
          <div className="home-actions">
            <Button asChild><Link href="/directory">Explore members <ArrowRight /></Link></Button>
            <Button asChild variant="outline"><Link href="/communities">Browse communities</Link></Button>
          </div>
        </div>
        <div className="welcome-illustration" aria-hidden="true"><span /><span /><span /><UsersRound size={36} /></div>
      </header>

      <section className="home-feed-section" aria-labelledby="questions-heading">
        <div className="section-heading">
          <div><span className="eyebrow">From the PEC community</span><h2 id="questions-heading">Recent questions</h2></div>
          <Button asChild variant="ghost"><Link href="/communities">Explore communities <ArrowRight /></Link></Button>
        </div>
        {questions.isLoading ? <LoadingState label="Loading recent questions" /> : questions.isError ? (
          <RetryState title="Couldn’t load recent questions" onRetry={() => void questions.refetch()} />
        ) : questions.data?.items.length ? (
          <div className="home-question-list">
            {questions.data.items.map((post) => <Link className="home-question-card card-surface" key={post.id} href={`/communities/${post.community_id}/questions/${post.id}`}>
              <span className="home-feed-icon"><MessageCircleQuestion size={18} /></span><span><strong>{post.title}</strong><small>{post.tags.join(" · ") || "Community question"}</small></span><ArrowRight size={16} />
            </Link>)}
          </div>
        ) : <EmptyState title="No questions yet" message="Join a community to start a conversation." action={<Button asChild variant="outline"><Link href="/communities">Browse communities</Link></Button>} />}
      </section>

      <section className="home-feed-section" aria-labelledby="mentors-heading">
        <div className="section-heading">
          <div><span className="eyebrow">Learn from one another</span><h2 id="mentors-heading">Mentors open to connect</h2></div>
          <Button asChild variant="ghost"><Link href="/mentors">Browse mentors <ArrowRight /></Link></Button>
        </div>
        {mentors.isLoading ? <LoadingState label="Loading mentors" /> : mentors.isError ? (
          <RetryState title="Couldn’t load mentors" onRetry={() => void mentors.refetch()} />
        ) : mentors.data?.items.length ? <div className="member-grid">{mentors.data.items.map((member) => <MemberCard key={member.id} member={member} />)}</div> : (
          <EmptyState title="No mentors listed yet" message="Mentors will appear here when members open their mentoring profiles." action={<Button asChild variant="outline"><Link href="/mentors">Explore mentoring</Link></Button>} />
        )}
      </section>

      <section className="home-feed-section" aria-labelledby="referrals-heading">
        <div className="section-heading">
          <div><span className="eyebrow">Opportunities from alumni</span><h2 id="referrals-heading">Recent referrals</h2></div>
          <Button asChild variant="ghost"><Link href="/referrals">View all referrals <ArrowRight /></Link></Button>
        </div>
        {referrals.isLoading ? <LoadingState label="Loading referrals" /> : referrals.isError ? (
          <RetryState title="Couldn’t load referrals" onRetry={() => void referrals.refetch()} />
        ) : referrals.data?.items.length ? (
          <div className="home-referral-list">{referrals.data.items.map((referral) => <Card key={referral.id}><CardContent className="home-referral-item"><span className="home-feed-icon"><BriefcaseBusiness size={18} /></span><div><strong>{referral.role_title}</strong><span>{referral.company} · {referral.location || "Location not specified"}</span></div><Button asChild variant="outline" size="sm"><Link href={`/referrals/${referral.id}`}>Details</Link></Button></CardContent></Card>)}</div>
        ) : <EmptyState title="No referrals posted yet" message="Opportunities shared by PEC alumni will appear here." action={<Button asChild variant="outline"><Link href="/referrals">Explore referrals</Link></Button>} />}
      </section>

      <section className="home-feed-section" aria-labelledby="events-heading">
        <div className="section-heading">
          <div><span className="eyebrow">Meet your community</span><h2 id="events-heading">Upcoming PEC events</h2></div>
          <Button asChild variant="ghost"><Link href="/events">Explore events <ArrowRight /></Link></Button>
        </div>
        {events.isLoading ? <LoadingState label="Loading upcoming events" /> : events.isError ? (
          <RetryState title="Couldn’t load upcoming events" onRetry={() => void events.refetch()} />
        ) : events.data?.items.length ? (
          <div className="home-question-list">{events.data.items.map((event) => <Link className="home-question-card card-surface" key={event.id} href="/events">
            <span className="home-feed-icon"><CalendarDays size={18} /></span><span><strong>{event.title}</strong><small>{formatLocalDate(event.starts_at, "EEE, d MMM · h:mm a")} · {event.going_count ?? 0} going</small></span><ArrowRight size={16} />
          </Link>)}</div>
        ) : <EmptyState title="No upcoming events" message="Community events will appear here when members host them." action={<Button asChild variant="outline"><Link href="/events">Browse events</Link></Button>} />}
      </section>

      <section className="home-feed-section" aria-labelledby="more-heading">
        <div className="section-heading"><div><span className="eyebrow">Explore more</span><h2 id="more-heading">Build the PEC network together</h2></div></div>
        <div className="phase-two-shortcuts">
          <Link href="/experiences"><BookOpenCheck /><span><strong>Experience library</strong><small>Placement and interview advice</small></span><ArrowRight /></Link>
          <Link href="/resume-reviews"><FileCheck2 /><span><strong>Resume reviews</strong><small>Request or give peer feedback</small></span><ArrowRight /></Link>
          <Link href="/startups"><Lightbulb /><span><strong>Startup directory</strong><small>Discover PEC-founded ventures</small></span><ArrowRight /></Link>
          <Link href="/leaderboard"><Award /><span><strong>Leaderboard</strong><small>Recognize community contributions</small></span><ArrowRight /></Link>
        </div>
      </section>

      <div className="home-bottom-grid">
        <Card className="home-note"><CardContent><div><span className="eyebrow">Built around trust</span><h2>A private place to keep PEC connections going.</h2><p>Profiles are visible to verified community members, with privacy controls in your settings.</p></div><Button asChild variant="ghost"><Link href="/settings">Review your privacy <ArrowRight /></Link></Button></CardContent></Card>
        <Card className="home-note"><CardContent><span className="home-feed-icon"><CalendarClock /></span><div><span className="eyebrow">Mentoring sessions</span><p>Your sessions will appear when the backend exposes a booking list.</p><Button asChild variant="outline"><Link href="/mentors/sessions">My sessions <ArrowRight /></Link></Button></div></CardContent></Card>
      </div>
    </div>
  );
}
