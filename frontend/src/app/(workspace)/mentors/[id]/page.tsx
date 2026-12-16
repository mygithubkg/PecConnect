"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { formatLocalDate } from "@/lib/dates";
import { ArrowLeft, CalendarClock, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ReportDialog } from "@/components/features/report-dialog";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMember } from "@/lib/api/workspace";
import { getMentorStats, listMentorReviews, listMentorAvailability, requestBooking } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";

function initials(name: string | null) {
  return name?.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
}

function subscribeToTimeZone(callback: () => void) {
  window.addEventListener("focus", callback);
  return () => window.removeEventListener("focus", callback);
}

export default function MentorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [selectedSlot, setSelectedSlot] = useState("");
  const timeZone = useSyncExternalStore(subscribeToTimeZone, localTimeZone, () => "Asia/Kolkata");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const member = useQuery({ queryKey: ["members", id], queryFn: () => getMember(id) });
  const slots = useQuery({ queryKey: ["mentors", id, "availability"], queryFn: () => listMentorAvailability(id) });
  const stats = useQuery({ queryKey: ["mentors", id, "stats"], queryFn: () => getMentorStats(id) });
  const reviews = useQuery({ queryKey: ["mentors", id, "reviews"], queryFn: () => listMentorReviews(id) });
  const booking = useMutation({
    mutationFn: () => requestBooking({ mentor_id: id, slot_id: selectedSlot, topic: topic.trim(), message: message.trim() }),
    onSuccess: async () => {
      setSelectedSlot("");
      setTopic("");
      setMessage("");
      await queryClient.invalidateQueries({ queryKey: ["mentors", id, "availability"] });
      toast.success("Your mentoring request was sent.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not request this session."),
  });

  if (member.isLoading || slots.isLoading || stats.isLoading || reviews.isLoading) return <LoadingState label="Loading mentor profile and availability" />;
  if (member.isError || slots.isError || stats.isError || reviews.isError) {
    return <RetryState title="We couldn’t load this mentor" onRetry={() => {
      void member.refetch();
      void slots.refetch();
      void stats.refetch();
      void reviews.refetch();
    }} />;
  }
  if (!member.data) return <EmptyState title="Mentor not found" message="This member may no longer be available for mentoring." />;

  const mentor = member.data;
  const availableSlots = slots.data?.items.filter((slot) => !("is_booked" in slot && slot.is_booked)) ?? [];
  const reviewItems = reviews.data?.items ?? [];
  const zoneLabel = timeZone.replaceAll("_", " ");
  const hasMentorStats = Boolean(
    (stats.data?.sessions_completed ?? 0) > 0 || stats.data?.average_rating !== null,
  );

  return (
    <div className="feature-page">
      <Button asChild variant="ghost" className="back-link"><Link href="/mentors"><ArrowLeft /> Back to mentors</Link></Button>
      <Card className="member-profile-card">
        <CardContent>
          <div className="member-profile-heading">
            <span className="avatar-profile" aria-hidden="true">{initials(mentor.full_name)}</span>
            <div><span className="eyebrow">PEC mentor</span><h1>{mentor.full_name || "PEC member"}</h1><p>{mentor.headline || `${mentor.branch || "PEC"} · ${mentor.current_role || "Mentor"}`}</p></div>
          </div>
          {mentor.bio && <section className="member-profile-section"><h2>About</h2><p>{mentor.bio}</p></section>}
          {mentor.skills.length > 0 && <section className="member-profile-section"><h2>Topics and skills</h2><div className="member-tags">{mentor.skills.map((skill) => <span key={skill}>{skill}</span>)}</div></section>}
          {hasMentorStats && (
            <div className="mentor-stat-grid">
              <div><strong>{stats.data?.average_rating?.toFixed(1) ?? "—"}</strong><span>Average rating</span></div>
              <div><strong>{stats.data?.sessions_completed ?? 0}</strong><span>Sessions completed</span></div>
              <div><strong>{stats.data ? `${Math.round(stats.data.response_rate)}%` : "—"}</strong><span>Response rate</span></div>
            </div>
          )}
          <ReportDialog targetType="user" targetId={mentor.id} />
        </CardContent>
      </Card>

      <section className="feature-section">
        <div className="feature-results-heading"><h2>Request a mentoring session</h2><span>Times shown in {zoneLabel}</span></div>
        {availableSlots.length === 0 ? (
          <EmptyState title="No open slots right now" message="Check back soon. The mentor may add availability later." />
        ) : (
          <Card className="booking-card"><CardContent>
            <fieldset className="slot-picker">
              <legend>Choose a time</legend>
              {availableSlots.map((slot) => (
                <label key={slot.id} className={selectedSlot === slot.id ? "slot-choice slot-choice-selected" : "slot-choice"}>
                  <input type="radio" name="slot" value={slot.id} checked={selectedSlot === slot.id} onChange={() => setSelectedSlot(slot.id)} />
                  <CalendarClock size={17} />
                  <span>{formatLocalDate(slot.starts_at, "EEE, d MMM · h:mm a", timeZone)} – {formatLocalDate(slot.ends_at, "h:mm a", timeZone)}</span>
                </label>
              ))}
            </fieldset>
            <label className="form-field"><span>Topic</span><input className="field-control" maxLength={160} value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="What would you like to discuss?" /></label>
            <label className="form-field"><span>Short message</span><textarea className="field-control field-textarea" rows={4} maxLength={3000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Share a little context for the mentor." /></label>
            <small className="form-help character-count">{message.length}/3000</small>
            <Button disabled={!selectedSlot || !topic.trim() || booking.isPending} onClick={() => booking.mutate()}>{booking.isPending ? "Sending request…" : "Confirm request"}</Button>
            <small className="form-help">Booking requests can be created, but the backend does not yet expose a session list or request status page.</small>
          </CardContent></Card>
        )}
      </section>

      {reviewItems.length > 0 && (
        <section className="feature-section">
          <div className="feature-results-heading"><h2>Reviews</h2><span>{reviewItems.length}</span></div>
          <div className="review-list">
            {reviewItems.map((review) => <Card key={review.id}><CardContent className="review-card">
              <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: review.rating }, (_, index) => <Star key={index} size={15} fill="currentColor" />)}</span>
              <p>{review.comment || "No written comment."}</p>
              <small className="form-help">{formatLocalDate(review.created_at)}</small>
            </CardContent></Card>)}
          </div>
        </section>
      )}
    </div>
  );
}
