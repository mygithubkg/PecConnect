"use client";

import Link from "next/link";
import { useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  FileCheck2,
  Lightbulb,
  MapPin,
  MessageCircleQuestion,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { PecOfficialLogo } from "@/components/brand/pec-brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { MemberCard } from "@/features/members/member-card";
import { getMyProfile, saveIntroduction } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { listEvents, listIntroductions, listMembers, listPosts, listReferrals } from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

type HomeFeedTab = "all" | "introductions" | "questions" | "opportunities" | "events";

function initials(name: string | null | undefined): string {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

export default function HomePage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<HomeFeedTab>("all");
  const [draftOverride, setDraftOverride] = useState<string | null>(null);

  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const introductions = useInfiniteQuery({
    queryKey: ["home", "introductions"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listIntroductions({ limit: 8, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const questions = useQuery({ queryKey: ["home", "questions"], queryFn: () => listPosts({ sort: "new", limit: 4 }) });
  const mentors = useQuery({ queryKey: ["home", "mentors"], queryFn: () => listMembers({ open_to_mentoring: "true", limit: 3 }) });
  const referrals = useQuery({ queryKey: ["home", "referrals"], queryFn: () => listReferrals({ limit: 3 }) });
  const events = useQuery({ queryKey: ["home", "events"], queryFn: () => listEvents({ limit: 3 }) });

  const postIntro = useMutation({
    mutationFn: (text: string) => saveIntroduction(text),
    onSuccess: async () => {
      setDraftOverride(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["me", "profile"] }),
        queryClient.invalidateQueries({ queryKey: ["home", "introductions"] }),
        queryClient.invalidateQueries({ queryKey: ["introductions"] }),
      ]);
      toast.success("Your introduction is live in the PEC feed.");
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not save your introduction.");
    },
  });

  if (profile.isLoading) return <LoadingState label="Loading your PECConnect home" />;
  if (profile.isError) return <RetryState title="We couldn’t load your home page" onRetry={() => void profile.refetch()} />;

  const me = profile.data;
  const firstName = me?.full_name?.trim().split(/\s+/)[0] || "there";
  const currentBio = me?.bio ?? "";
  const introDraft = draftOverride ?? currentBio;
  const trimmedDraft = introDraft.trim();
  const hasIntroChanged = trimmedDraft !== currentBio.trim();
  const canSubmitIntro = trimmedDraft.length > 0 && hasIntroChanged && !postIntro.isPending;

  const introItems = introductions.data?.pages.flatMap((page) => page.items) ?? [];
  const questionItems = questions.data?.items ?? [];
  const referralItems = referrals.data?.items ?? [];
  const mentorItems = mentors.data?.items ?? [];
  const eventItems = events.data?.items ?? [];

  const hasIntros = introItems.length > 0;
  const hasQuestions = questionItems.length > 0;
  const hasReferrals = referralItems.length > 0;
  const hasMentors = mentorItems.length > 0;
  const hasOpportunities = hasReferrals || hasMentors;
  const hasEvents = eventItems.length > 0;

  const visibleTabs: Array<{ id: HomeFeedTab; label: string }> = [
    { id: "all", label: "All activity" },
    ...(hasIntros ? [{ id: "introductions" as const, label: "Introductions" }] : []),
    ...(hasQuestions ? [{ id: "questions" as const, label: "Questions" }] : []),
    ...(hasOpportunities ? [{ id: "opportunities" as const, label: "Opportunities" }] : []),
    ...(hasEvents ? [{ id: "events" as const, label: "Events" }] : []),
  ];

  const effectiveTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : "all";
  const visibleIntros = effectiveTab === "introductions" ? introItems : introItems.slice(0, 5);

  const showIntroductions = (effectiveTab === "all" || effectiveTab === "introductions") && (hasIntros || introductions.isError);
  const showQuestions = (effectiveTab === "all" || effectiveTab === "questions") && (hasQuestions || questions.isError);
  const showReferrals = (effectiveTab === "all" || effectiveTab === "opportunities") && (hasReferrals || referrals.isError);
  const showMentors = (effectiveTab === "all" || effectiveTab === "opportunities") && (hasMentors || mentors.isError);
  const showEvents = (effectiveTab === "all" || effectiveTab === "events") && (hasEvents || events.isError);

  const hasAnyFeedActivity = hasIntros || hasQuestions || hasOpportunities || hasEvents;
  const anyFeedLoading = introductions.isLoading || questions.isLoading || referrals.isLoading || mentors.isLoading || events.isLoading;
  const anyFeedError = introductions.isError || questions.isError || referrals.isError || mentors.isError || events.isError;

  return (
    <div className="home-page feature-page">
      <header className="home-welcome card-surface">
        <div>
          <span className="eyebrow">Punjab Engineering College · Chandigarh</span>
          <h1>Welcome back, {firstName}.</h1>
          <p>See who recently joined PECConnect, share an introduction, or jump into community discussions.</p>
          <div className="home-actions">
            <Button asChild><Link href="/directory">Explore members <ArrowRight /></Link></Button>
            <Button asChild variant="outline"><Link href="/communities">Browse communities</Link></Button>
          </div>
        </div>
        <div className="home-welcome-crest" aria-hidden="true">
          <PecOfficialLogo height={44} priority />
          <span>Sector 12 · Chandigarh</span>
        </div>
      </header>

      <form
        className="home-composer card-surface"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmitIntro) return;
          postIntro.mutate(trimmedDraft);
        }}
      >
        <span className="avatar-large" aria-hidden="true">{initials(me?.full_name)}</span>
        <div className="home-composer-main">
          <label htmlFor="home-intro-input" className="sr-only">Share your introduction with the PEC community</label>
          <textarea
            id="home-intro-input"
            className="home-composer-input"
            rows={2}
            maxLength={2000}
            value={introDraft}
            onChange={(event) => setDraftOverride(event.target.value)}
            placeholder="Say hello to PECConnect — share your branch, what you're working on, or how members can connect with you..."
          />
          <div className="home-composer-footer">
            <span className="home-composer-meta">
              <Sparkles size={14} aria-hidden="true" />
              {currentBio ? "Your intro appears in the community feed" : "New here? Introduce yourself to PEC"}
              {" · "}
              <span>{introDraft.length}/2000</span>
            </span>
            <Button type="submit" size="sm" disabled={!canSubmitIntro}>
              <Send size={14} aria-hidden="true" />
              {postIntro.isPending ? "Posting…" : currentBio ? "Update intro" : "Post introduction"}
            </Button>
          </div>
        </div>
      </form>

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

      {anyFeedLoading && !hasAnyFeedActivity && !anyFeedError && (
        <LoadingState label="Loading recent PEC activity" />
      )}

      {!anyFeedLoading && !hasAnyFeedActivity && !anyFeedError && (
        <EmptyState
          title="Nothing in the feed yet"
          message="Share a quick introduction above or join a PEC community to start the conversation."
          action={<Button asChild variant="outline"><Link href="/communities">Browse communities</Link></Button>}
        />
      )}

      {showIntroductions && (
        <section className="home-feed-section" aria-labelledby="introductions-heading">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Latest member messages</span>
              <h2 id="introductions-heading">Recent introductions</h2>
            </div>
            <Button asChild variant="ghost"><Link href="/introductions">View all <ArrowRight /></Link></Button>
          </div>
          {introductions.isError ? (
            <RetryState title="Couldn’t load recent introductions" onRetry={() => void introductions.refetch()} />
          ) : (
            <div className="home-intro-stream card-surface">
              {visibleIntros.map((member) => {
                const roleText = member.member_type === "student" ? "Student" : "Alumnus";
                const metaParts = [
                  roleText,
                  member.branch,
                  member.graduation_year ? `Class of ${member.graduation_year}` : null,
                ].filter(Boolean);
                return (
                  <article key={member.id} className="home-intro-item">
                    <Link href={`/members/${member.id}`} className="avatar-large home-intro-avatar" aria-label={`View ${member.full_name || "member"} profile`}>
                      {initials(member.full_name)}
                    </Link>
                    <div className="home-intro-content">
                      <div className="home-intro-header">
                        <div className="home-intro-author">
                          <Link href={`/members/${member.id}`} className="member-name">
                            {member.full_name || "PEC member"}
                          </Link>
                          <span className="home-intro-meta">{metaParts.join(" · ")}</span>
                        </div>
                        <time dateTime={member.created_at} className="home-intro-time">
                          {formatLocalDate(member.created_at, "d MMM")}
                        </time>
                      </div>
                      {member.headline && <p className="home-intro-headline">{member.headline}</p>}
                      {member.bio && <p className="home-intro-message">{member.bio}</p>}
                      <div className="home-intro-footer">
                        <div className="member-card-details">
                          {member.current_company && <span><Building2 size={14} aria-hidden="true" />{member.current_company}</span>}
                          {member.city && <span><MapPin size={14} aria-hidden="true" />{member.city}</span>}
                        </div>
                        <Link href={`/members/${member.id}`} className="home-intro-link">
                          View profile <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {effectiveTab === "introductions" && introductions.hasNextPage && (
            <Button
              className="load-more-button"
              variant="outline"
              onClick={() => void introductions.fetchNextPage()}
              disabled={introductions.isFetchingNextPage}
            >
              {introductions.isFetchingNextPage ? "Loading…" : "Load older introductions"}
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
          {questions.isError ? (
            <RetryState title="Couldn’t load recent questions" onRetry={() => void questions.refetch()} />
          ) : (
            <div className="home-question-list">
              {questionItems.map((post) => (
                <Link className="home-question-card card-surface" key={post.id} href={`/communities/${post.community_id}/questions/${post.id}`}>
                  <span className="home-feed-icon"><MessageCircleQuestion size={18} /></span>
                  <span><strong>{post.title}</strong><small>{post.tags.join(" · ") || "Community question"}</small></span>
                  <ArrowRight size={16} />
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {showReferrals && (
        <section className="home-feed-section" aria-labelledby="referrals-heading">
          <div className="section-heading">
            <div><span className="eyebrow">Opportunities from alumni</span><h2 id="referrals-heading">Recent referrals</h2></div>
            <Button asChild variant="ghost"><Link href="/referrals">View all referrals <ArrowRight /></Link></Button>
          </div>
          {referrals.isError ? (
            <RetryState title="Couldn’t load referrals" onRetry={() => void referrals.refetch()} />
          ) : (
            <div className="home-referral-list">
              {referralItems.map((referral) => (
                <Card key={referral.id}>
                  <CardContent className="home-referral-item">
                    <span className="home-feed-icon"><BriefcaseBusiness size={18} /></span>
                    <div><strong>{referral.role_title}</strong><span>{referral.company} · {referral.location || "Location not specified"}</span></div>
                    <Button asChild variant="outline" size="sm"><Link href={`/referrals/${referral.id}`}>Details</Link></Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {showMentors && (
        <section className="home-feed-section" aria-labelledby="mentors-heading">
          <div className="section-heading">
            <div><span className="eyebrow">Learn from one another</span><h2 id="mentors-heading">Mentors open to connect</h2></div>
            <Button asChild variant="ghost"><Link href="/mentors">Browse mentors <ArrowRight /></Link></Button>
          </div>
          {mentors.isError ? (
            <RetryState title="Couldn’t load mentors" onRetry={() => void mentors.refetch()} />
          ) : (
            <div className="member-grid">{mentorItems.map((member) => <MemberCard key={member.id} member={member} />)}</div>
          )}
        </section>
      )}

      {showEvents && (
        <section className="home-feed-section" aria-labelledby="events-heading">
          <div className="section-heading">
            <div><span className="eyebrow">Meet your community</span><h2 id="events-heading">Upcoming PEC events</h2></div>
            <Button asChild variant="ghost"><Link href="/events">Explore events <ArrowRight /></Link></Button>
          </div>
          {events.isError ? (
            <RetryState title="Couldn’t load upcoming events" onRetry={() => void events.refetch()} />
          ) : (
            <div className="home-question-list">
              {eventItems.map((event) => (
                <Link className="home-question-card card-surface" key={event.id} href="/events">
                  <span className="home-feed-icon"><CalendarDays size={18} /></span>
                  <span><strong>{event.title}</strong><small>{formatLocalDate(event.starts_at, "EEE, d MMM · h:mm a")} · {event.going_count ?? 0} going</small></span>
                  <ArrowRight size={16} />
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {effectiveTab === "all" && (
        <>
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
        </>
      )}
    </div>
  );
}
