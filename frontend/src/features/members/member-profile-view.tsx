"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  BriefcaseBusiness,
  ExternalLink,
  GraduationCap,
  MapPin,
  MessageSquare,
  Pencil,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PixelBanner } from "@/components/features/pixel-banner";
import { ReportDialog } from "@/components/features/report-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { clearIntroduction, getMyProfile, saveIntroduction } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { getMember, getMemberRecognition, getMemberSharedContext } from "@/lib/api/workspace";
import { memberProfileHref } from "@/lib/username";

export function MemberProfileView({
  identifier,
  canonicalizeUrl = false,
}: Readonly<{
  identifier: string;
  canonicalizeUrl?: boolean;
}>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editingIntro, setEditingIntro] = useState(false);
  const [introDraft, setIntroDraft] = useState<string | null>(null);

  const me = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const member = useQuery({
    queryKey: ["members", identifier],
    queryFn: () => getMember(identifier),
    enabled: Boolean(identifier),
  });

  const memberId = member.data?.id;
  const isOwnProfile = Boolean(me.data?.id && memberId && me.data.id === memberId);

  const recognition = useQuery({
    queryKey: ["members", memberId, "recognition"],
    queryFn: () => getMemberRecognition(memberId!),
    enabled: Boolean(memberId),
  });
  const sharedContext = useQuery({
    queryKey: ["members", memberId, "shared-context"],
    queryFn: () => getMemberSharedContext(memberId!),
    enabled: Boolean(memberId) && !isOwnProfile,
  });

  const invalidateProfileQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["me", "profile"] }),
      queryClient.invalidateQueries({ queryKey: ["members", identifier] }),
      queryClient.invalidateQueries({ queryKey: ["home", "feed"] }),
      queryClient.invalidateQueries({ queryKey: ["introductions"] }),
    ]);
  };

  const saveIntroMutation = useMutation({
    mutationFn: (text: string) => saveIntroduction(text),
    onSuccess: async () => {
      setIntroDraft(null);
      setEditingIntro(false);
      await invalidateProfileQueries();
      toast.success("Your introduction is now updated on your profile and home feed.");
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not save your introduction.");
    },
  });

  const clearIntroMutation = useMutation({
    mutationFn: () => clearIntroduction(),
    onSuccess: async () => {
      setIntroDraft(null);
      setEditingIntro(false);
      await invalidateProfileQueries();
      toast.success("Your introduction has been removed.");
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not remove your introduction.");
    },
  });

  useEffect(() => {
    if (canonicalizeUrl && member.data) {
      const targetHref = memberProfileHref(member.data);
      if (targetHref !== `/members/${identifier}`) {
        router.replace(targetHref);
      }
    }
  }, [canonicalizeUrl, identifier, member.data, router]);

  if (member.isLoading) return <LoadingState label="Loading member profile" />;
  if (member.isError) return <RetryState title="We couldn’t load this profile" onRetry={() => void member.refetch()} />;
  if (!member.data) return <EmptyState title="Member not found" message="This profile may no longer be available." />;

  const person = member.data;
  const roleLabel = person.member_type === "student" ? "Student" : "Alumnus";
  const defaultHeadline = person.current_role && person.current_company
    ? `${person.current_role} at ${person.current_company}`
    : `${roleLabel}${person.branch ? ` · ${person.branch}` : ""}`;
  const headlineText = person.headline || defaultHeadline;

  const locationText = [person.city, person.country].filter(Boolean).join(", ");
  const educationDetail = [
    person.degree || "PEC Chandigarh",
    person.branch,
    person.graduation_year ? `Class of ${person.graduation_year}` : null,
    person.current_year ? `Year ${person.current_year}` : null,
  ].filter(Boolean).join(" · ");

  const hasExperienceSection = Boolean(
    person.current_company || person.current_role || person.industry || person.branch || person.degree || person.graduation_year || person.current_year,
  );
  const hasSkillsOrInterests = person.skills.length > 0 || person.interests.length > 0;

  const shared = sharedContext.data;
  const hasSameBranch = Boolean(shared?.same_branch && person.branch);
  const hasSameBatch = Boolean(shared?.same_batch && person.graduation_year);
  const sharedCommunities = shared?.shared_communities ?? [];
  const hasSharedContext = !isOwnProfile && (hasSameBranch || hasSameBatch || sharedCommunities.length > 0);

  const reputationPoints = recognition.data?.reputation_points ?? 0;
  const badges = recognition.data?.badges ?? [];
  const hasRecognition = reputationPoints > 0 || badges.length > 0;
  const hasFlags = Boolean(person.open_to_mentoring || person.open_to_referrals || person.open_to_chat);

  const currentBio = person.bio ?? "";
  const isEditingIntro = isEditingIntroState(isOwnProfile, editingIntro, currentBio);
  const draftValue = introDraft ?? currentBio;
  const trimmedDraft = draftValue.trim();
  const hasIntroChanged = trimmedDraft !== currentBio.trim();
  const isIntroBusy = saveIntroMutation.isPending || clearIntroMutation.isPending;
  const canSaveIntro = trimmedDraft.length > 0 && hasIntroChanged && !isIntroBusy;

  return (
    <div className="feature-page member-profile-page linkedin-profile-page">
      <Button asChild variant="ghost" className="back-link">
        <Link href="/directory"><ArrowLeft /> Back to directory</Link>
      </Button>

      <Card className="linkedin-profile-hero">
        <div className="linkedin-banner-wrap">
          <PixelBanner seedKey={person.id} className="linkedin-banner-canvas" />
        </div>

        <CardContent className="linkedin-hero-body">
          <div className="linkedin-hero-top">
            <div className="linkedin-avatar-ring">
              <MemberAvatar
                src={person.avatar_url}
                name={person.full_name}
                size={112}
                className="linkedin-avatar-img"
              />
            </div>

            <div className="linkedin-hero-actions">
              {isOwnProfile ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/settings"><Pencil size={15} /> Edit profile</Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="sm">
                    <Link href={`/communities?peer=${encodeURIComponent(person.id)}`}>
                      <MessageSquare size={14} /> Message
                    </Link>
                  </Button>
                  {person.open_to_mentoring && (
                    <Button asChild variant="outline" size="sm">
                      <Link href="/mentors">Explore mentoring</Link>
                    </Button>
                  )}
                  <ReportDialog targetType="user" targetId={person.id} />
                </>
              )}
              {person.linkedin_url && (
                <Button asChild variant="outline" size="sm">
                  <a href={person.linkedin_url} target="_blank" rel="noreferrer">
                    LinkedIn <ExternalLink size={14} />
                  </a>
                </Button>
              )}
            </div>
          </div>

          <div className="linkedin-identity">
            <div className="linkedin-name-row">
              <h1>{person.full_name || "PEC member"}</h1>
              <span className="linkedin-verified-pill">
                <ShieldCheck size={14} aria-hidden="true" />
                Verified PEC
              </span>
            </div>

            <p className="linkedin-headline">{headlineText}</p>

            <div className="linkedin-meta-row">
              {locationText && (
                <span><MapPin size={14} aria-hidden="true" />{locationText}</span>
              )}
              {educationDetail && (
                <span><GraduationCap size={14} aria-hidden="true" />{educationDetail}</span>
              )}
              {reputationPoints > 0 && (
                <span><Award size={14} aria-hidden="true" />{reputationPoints} reputation</span>
              )}
            </div>

            {hasFlags && (
              <div className="member-card-flags linkedin-open-to">
                {person.open_to_mentoring && <span>Open to mentoring</span>}
                {person.open_to_referrals && <span>Open to referrals</span>}
                {person.open_to_chat && <span>Open to chat</span>}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {(isOwnProfile || currentBio.trim().length > 0) && (
        <Card className="linkedin-section-card">
          <CardContent className="linkedin-section-content">
            <div className="linkedin-section-head">
              <div>
                <h2>About &amp; Introduction</h2>
                {isOwnProfile && (
                  <p className="linkedin-section-sub">
                    Your introduction appears on your profile and in the recent introductions feed on Home.
                  </p>
                )}
              </div>
              {isOwnProfile && !isEditingIntro && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIntroDraft(currentBio);
                    setEditingIntro(true);
                  }}
                >
                  <Pencil size={14} /> Edit introduction
                </Button>
              )}
            </div>

            {isEditingIntro ? (
              <form
                className="profile-intro-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!canSaveIntro) return;
                  saveIntroMutation.mutate(trimmedDraft);
                }}
              >
                <label htmlFor="profile-intro-textarea" className="sr-only">
                  Write or edit your PEC introduction
                </label>
                <textarea
                  id="profile-intro-textarea"
                  className="profile-intro-textarea"
                  rows={4}
                  maxLength={2000}
                  value={draftValue}
                  onChange={(event) => setIntroDraft(event.target.value)}
                  placeholder="Introduce yourself to PECConnect — share your branch, what you're working on, or how fellow students and alumni can reach out..."
                />
                <div className="profile-intro-footer">
                  <span className="home-composer-meta">
                    <Sparkles size={14} aria-hidden="true" />
                    <span>{draftValue.length}/2000 characters</span>
                  </span>
                  <div className="profile-intro-actions">
                    {currentBio.trim().length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isIntroBusy}
                        onClick={() => clearIntroMutation.mutate()}
                      >
                        <Trash2 size={14} /> Remove
                      </Button>
                    )}
                    {currentBio.trim().length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isIntroBusy}
                        onClick={() => {
                          setIntroDraft(null);
                          setEditingIntro(false);
                        }}
                      >
                        <X size={14} /> Cancel
                      </Button>
                    )}
                    <Button type="submit" size="sm" disabled={!canSaveIntro}>
                      <Send size={14} />
                      {saveIntroMutation.isPending ? "Saving…" : currentBio.trim() ? "Save introduction" : "Post introduction"}
                    </Button>
                  </div>
                </div>
              </form>
            ) : (
              <p className="linkedin-about-copy">{currentBio}</p>
            )}
          </CardContent>
        </Card>
      )}

      {hasExperienceSection && (
        <Card className="linkedin-section-card">
          <CardContent className="linkedin-section-content">
            <h2>Experience &amp; Education</h2>
            <div className="linkedin-timeline">
              {(person.current_company || person.current_role) && (
                <div className="linkedin-timeline-item">
                  <span className="linkedin-timeline-icon" aria-hidden="true">
                    <BriefcaseBusiness size={18} />
                  </span>
                  <div>
                    <strong>{person.current_role || roleLabel}</strong>
                    <p>{[person.current_company, person.industry].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
              )}

              <div className="linkedin-timeline-item">
                <span className="linkedin-timeline-icon" aria-hidden="true">
                  <GraduationCap size={18} />
                </span>
                <div>
                  <strong>Punjab Engineering College, Chandigarh</strong>
                  <p>
                    {[
                      person.degree,
                      person.branch,
                      person.admission_year && person.graduation_year
                        ? `${person.admission_year} – ${person.graduation_year}`
                        : person.graduation_year
                          ? `Class of ${person.graduation_year}`
                          : person.current_year
                            ? `Year ${person.current_year} student`
                            : null,
                    ].filter(Boolean).join(" · ") || roleLabel}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {hasSkillsOrInterests && (
        <Card className="linkedin-section-card">
          <CardContent className="linkedin-section-content">
            <h2>Skills &amp; Interests</h2>
            {person.skills.length > 0 && (
              <div className="linkedin-tag-group">
                <span className="linkedin-tag-label">Skills</span>
                <div className="member-tags">
                  {person.skills.map((skill) => <span key={skill}>{skill}</span>)}
                </div>
              </div>
            )}
            {person.interests.length > 0 && (
              <div className="linkedin-tag-group">
                <span className="linkedin-tag-label">Interests</span>
                <div className="member-tags">
                  {person.interests.map((interest) => <span key={interest}>{interest}</span>)}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {hasSharedContext && (
        <Card className="linkedin-section-card">
          <CardContent className="linkedin-section-content">
            <h2 className="linkedin-inline-heading"><UsersRound size={18} /> Shared PEC context</h2>
            <div className="warm-intro-list">
              {hasSameBranch && <span>Same branch: {person.branch}</span>}
              {hasSameBatch && <span>Same graduation batch: {person.graduation_year}</span>}
              {sharedCommunities.map((community) => <span key={community.id}>Both members of {community.name}</span>)}
            </div>
          </CardContent>
        </Card>
      )}

      {hasRecognition && (
        <Card className="linkedin-section-card">
          <CardContent className="linkedin-section-content">
            <h2 className="linkedin-inline-heading"><Award size={18} /> Community recognition</h2>
            {reputationPoints > 0 && (
              <p className="reputation-score">{reputationPoints}<span> reputation points</span></p>
            )}
            {badges.length > 0 && (
              <div className="badge-list">
                {badges.map((badge) => (
                  <span className="recognition-badge" key={badge.code}>
                    <Award size={16} />
                    <span><strong>{badge.title}</strong><small>{badge.description}</small></span>
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function isEditingIntroState(isOwnProfile: boolean, editingIntro: boolean, currentBio: string): boolean {
  if (!isOwnProfile) return false;
  return editingIntro || currentBio.trim().length === 0;
}
