"use client";

import Link from "next/link";
import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  GraduationCap,
  MapPin,
  MessageCircleQuestion,
  ShieldCheck,
} from "lucide-react";
import { PecOfficialLogo } from "@/components/brand/pec-brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { MemberCard } from "@/features/members/member-card";
import { getMyProfile } from "@/lib/api/auth";
import { getHomeFeed, listIntroductions } from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";
import { memberProfileHref } from "@/lib/username";
import { cn } from "@/lib/utils";

type HomeFeedTab = "all" | "introductions" | "questions" | "mentors" | "events";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<HomeFeedTab>("all");

  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const homeFeed = useQuery({ queryKey: ["home", "feed"], queryFn: getHomeFeed });
  const olderIntroductions = useInfiniteQuery({
    queryKey: ["home", "introductions", "more"],
    initialPageParam: homeFeed.data?.introductions.nextCursor ?? undefined,
    queryFn: ({ pageParam }) => listIntroductions({ limit: 8, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: false,
  });

  if (profile.isLoading) return <LoadingState label="Loading your PECConnect home" />;
  if (profile.isError) return <RetryState title="We couldn’t load your home page" onRetry={() => void profile.refetch()} />;

  const me = profile.data;
  const firstName = me?.full_name?.trim().split(/\s+/)[0] || "there";
  const ownProfileHref = me ? memberProfileHref(me) : "/directory";

  const baseIntros = homeFeed.data?.introductions.items ?? [];
  const extraIntros = olderIntroductions.data?.pages.flatMap((page) => page.items) ?? [];
  const seenIntroIds = new Set<string>();
  const introItems = [...baseIntros, ...extraIntros].filter((item) => {
    if (seenIntroIds.has(item.id)) return false;
    seenIntroIds.add(item.id);
    return true;
  });

  const questionItems = homeFeed.data?.posts.items ?? [];
  const mentorItems = homeFeed.data?.mentors.items ?? [];
  const eventItems = homeFeed.data?.events.items ?? [];

  const hasIntros = introItems.length > 0;
  const hasQuestions = questionItems.length > 0;
  const hasMentors = mentorItems.length > 0;
  const hasEvents = eventItems.length > 0;

  const visibleTabs: Array<{ id: HomeFeedTab; label: string }> = [
    { id: "all", label: "All activity" },
    ...(hasIntros ? [{ id: "introductions" as const, label: "Introductions" }] : []),
    ...(hasQuestions ? [{ id: "questions" as const, label: "Questions" }] : []),
    ...(hasMentors ? [{ id: "mentors" as const, label: "Mentors" }] : []),
    ...(hasEvents ? [{ id: "events" as const, label: "Events" }] : []),
  ];

  const effectiveTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : "all";
  const visibleIntros = effectiveTab === "introductions" ? introItems : introItems.slice(0, 6);
  const canLoadMoreIntros = Boolean(
    olderIntroductions.data ? olderIntroductions.hasNextPage : homeFeed.data?.introductions.nextCursor,
  );

  const showIntroductions = (effectiveTab === "all" || effectiveTab === "introductions") && hasIntros;
  const showQuestions = (effectiveTab === "all" || effectiveTab === "questions") && hasQuestions;
  const showMentors = (effectiveTab === "all" || effectiveTab === "mentors") && hasMentors;
  const showEvents = (effectiveTab === "all" || effectiveTab === "events") && hasEvents;
  const hasAnyFeedActivity = hasIntros || hasQuestions || hasMentors || hasEvents;

  return (
    <div className="home-page feature-page">
      <header className="home-welcome card-surface">
        <div>
          <span className="eyebrow">Punjab Engineering College · Chandigarh</span>
          <h1>Welcome back, {firstName}.</h1>
          <p>Discover members who recently joined PECConnect, read their introductions, or jump into community discussions.</p>
          <div className="home-actions">
            <Button asChild><Link href="/directory">Explore members <ArrowRight /></Link></Button>
            <Button asChild variant="outline"><Link href="/communities">Browse communities</Link></Button>
            {me && !me.bio && (
              <Button asChild variant="outline"><Link href={ownProfileHref}>Write your intro</Link></Button>
            )}
          </div>
        </div>
        <div className="home-welcome-crest" aria-hidden="true">
          <PecOfficialLogo height={44} priority />
          <span>Sector 12 · Chandigarh</span>
        </div>
      </header>

      {visibleTabs.length > 2 && (
        <div className="feature-tabs home-feed-tabs" role="tablist" aria-label="Home feed filter">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={effectiveTab === tab.id}
              className={cn("feature-tab", effectiveTab === tab.id && "feature-tab-active")}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {homeFeed.isLoading && <LoadingState label="Loading recent PEC activity" />}

      {homeFeed.isError && (
        <RetryState title="Couldn’t load your PEC feed" onRetry={() => void homeFeed.refetch()} />
      )}

      {!homeFeed.isLoading && !homeFeed.isError && !hasAnyFeedActivity && (
        <EmptyState
          title="Nothing in the feed yet"
          message="Add an introduction on your profile or join a PEC community to start the conversation."
          action={<Button asChild variant="outline"><Link href={ownProfileHref}>Go to profile</Link></Button>}
        />
      )}

      {showIntroductions && (
        <section className="home-feed-section" aria-labelledby="introductions-heading">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Latest member messages</span>
              <h2 id="introductions-heading">Recent introductions</h2>
            </div>
          </div>
          <div className="home-intro-cards">
            {visibleIntros.map((member) => {
              const roleBadge = member.member_type === "student" ? "Student" : "Alumnus";
              const profileHref = memberProfileHref(member);
              const subHeadline = member.headline
                || (member.current_role && member.current_company
                  ? `${member.current_role} at ${member.current_company}`
                  : [member.degree, member.branch].filter(Boolean).join(" · "))
                || roleBadge;
              const academicTag = [
                member.degree,
                member.branch,
                member.graduation_year
                  ? `Class of ${member.graduation_year}`
                  : member.current_year
                    ? `Year ${member.current_year}`
                    : null,
              ].filter(Boolean).join(" · ");

              return (
                <article key={member.id} className="home-intro-card card-surface">
                  <div className="home-intro-card-head">
                    <Link
                      href={profileHref}
                      className="home-intro-avatar"
                      aria-label={`View ${member.full_name || "member"} profile`}
                    >
                      <MemberAvatar src={member.avatar_url} name={member.full_name} size={48} />
                    </Link>
                    <div className="home-intro-identity">
                      <div className="home-intro-title-row">
                        <Link href={profileHref} className="member-name">
                          {member.full_name || "PEC member"}
                        </Link>
                        <span className="home-intro-role-pill">{roleBadge}</span>
                      </div>
                      <p className="home-intro-headline">{subHeadline}</p>
                    </div>
                    <time dateTime={member.created_at} className="home-intro-time">
                      {formatLocalDate(member.created_at, "d MMM yyyy")}
                    </time>
                  </div>

                  <div className="home-intro-facts">
                    {member.current_company && (
                      <span className="home-intro-fact">
                        <Building2 size={14} aria-hidden="true" />
                        {member.current_company}
                      </span>
                    )}
                    {member.current_role && (
                      <span className="home-intro-fact">
                        <BriefcaseBusiness size={14} aria-hidden="true" />
                        {member.current_role}
                      </span>
                    )}
                    {academicTag && (
                      <span className="home-intro-fact">
                        <GraduationCap size={14} aria-hidden="true" />
                        {academicTag}
                      </span>
                    )}
                    {member.city && (
                      <span className="home-intro-fact">
                        <MapPin size={14} aria-hidden="true" />
                        {member.city}
                      </span>
                    )}
                  </div>

                  {member.bio && <p className="home-intro-quote">{member.bio}</p>}

                  <div className="home-intro-footer">
                    <div className="member-card-flags">
                      {member.open_to_mentoring && <span>Open to mentoring</span>}
                      {member.open_to_referrals && <span>Open to referrals</span>}
                    </div>
                    <Link href={profileHref} className="home-intro-link">
                      View profile <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
          {canLoadMoreIntros && (
            <Button
              className="load-more-button"
              variant="outline"
              onClick={() => void olderIntroductions.fetchNextPage()}
              disabled={olderIntroductions.isFetchingNextPage}
            >
              {olderIntroductions.isFetchingNextPage ? "Loading…" : "Load older introductions"}
            </Button>
          )}
        </section>
      )}

      {showQuestions && (
        <section className="home-feed-section" aria-labelledby="questions-heading">
          <div className="section-heading">
            <div><span className="eyebrow">From the PEC community</span><h2 id="questions-heading">Recent questions</h2></div>
            <Button asChild variant="ghost"><Link href="/communities">Explore communities <ArrowRight /></Link></Button>
          </div>
          <div className="home-question-list">
            {questionItems.map((post) => (
              <Link className="home-question-card card-surface" key={post.id} href={`/communities/${post.community_id}/questions/${post.id}`}>
                <span className="home-feed-icon"><MessageCircleQuestion size={18} /></span>
                <span><strong>{post.title}</strong><small>{post.tags.join(" · ") || "Community question"}</small></span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {showMentors && (
        <section className="home-feed-section" aria-labelledby="mentors-heading">
          <div className="section-heading">
            <div><span className="eyebrow">Learn from one another</span><h2 id="mentors-heading">Mentors open to connect</h2></div>
            <Button asChild variant="ghost"><Link href="/mentors">Browse mentors <ArrowRight /></Link></Button>
          </div>
          <div className="member-grid">{mentorItems.map((member) => <MemberCard key={member.id} member={member} />)}</div>
        </section>
      )}

      {showEvents && (
        <section className="home-feed-section" aria-labelledby="events-heading">
          <div className="section-heading">
            <div><span className="eyebrow">Meet your community</span><h2 id="events-heading">Upcoming PEC events</h2></div>
            <Button asChild variant="ghost"><Link href="/events">Explore events <ArrowRight /></Link></Button>
          </div>
          <div className="home-question-list">
            {eventItems.map((event) => (
              <Link className="home-question-card card-surface" key={event.id} href="/events">
                <span className="home-feed-icon"><CalendarDays size={18} /></span>
                <span><strong>{event.title}</strong><small>{formatLocalDate(event.starts_at, "EEE, d MMM · h:mm a")} · {event.going_count ?? 0} going</small></span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {effectiveTab === "all" && (
        <div className="home-bottom-grid">
          <Card className="home-note">
            <CardContent>
              <div className="home-note-body">
                <div className="home-note-head">
                  <span className="home-feed-icon"><ShieldCheck size={18} /></span>
                  <span className="eyebrow">Privacy &amp; trust</span>
                </div>
                <h2>Your PEC profile, under your control.</h2>
                <p>Profiles are visible only to verified PEC members, with granular field controls in Settings.</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/settings">Review privacy settings <ArrowRight /></Link>
              </Button>
            </CardContent>
          </Card>
          <Card className="home-note">
            <CardContent>
              <div className="home-note-body">
                <div className="home-note-head">
                  <span className="home-feed-icon"><CalendarClock size={18} /></span>
                  <span className="eyebrow">Mentoring sessions</span>
                </div>
                <h2>Manage your 1-on-1 mentoring.</h2>
                <p>Review your scheduled sessions, track incoming requests, or update your mentoring availability.</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/mentors/sessions">My sessions <ArrowRight /></Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
