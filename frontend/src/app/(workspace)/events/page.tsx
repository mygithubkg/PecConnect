"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarDays, MapPin, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { createEvent, listEvents, rsvpToEvent } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
}

export default function EventsPage() {
  const queryClient = useQueryClient();
  const [timeZone] = useState(localTimeZone);
  const events = useInfiniteQuery({
    queryKey: ["events"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listEvents({ cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const create = useMutation({
    mutationFn: createEvent,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["events"] });
      toast.success("Your event has been published.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not publish the event."),
  });
  const rsvp = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "going" | "interested" | "cancelled" }) => rsvpToEvent(id, status),
    onSuccess: async (_, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["events"] });
      toast.success(variables.status === "cancelled" ? "Your RSVP was cancelled." : "Your RSVP has been saved.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update your RSVP."),
  });
  const items = events.data?.pages.flatMap((page) => page.items) ?? [];

  function submitEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const startsAt = String(values.get("starts_at") ?? "");
    const endsAt = String(values.get("ends_at") ?? "");
    create.mutate({
      title: String(values.get("title") ?? "").trim(),
      description: String(values.get("description") ?? "").trim(),
      starts_at: new Date(startsAt).toISOString(),
      ends_at: new Date(endsAt).toISOString(),
      timezone: timeZone,
      location: String(values.get("location") ?? "").trim() || null,
      meeting_url: String(values.get("meeting_url") ?? "").trim() || null,
      capacity: values.get("capacity") ? Number(values.get("capacity")) : null,
    }, { onSuccess: () => form.reset() });
  }

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Meet, learn, and build together</span><h1>PEC events</h1><p>Discover upcoming community events and RSVP in your local timezone ({timeZone.replaceAll("_", " ")}).</p></div>
        <span className="feature-heading-icon"><CalendarDays /></span>
      </header>

      <Card className="phase-two-form-card">
        <CardContent>
          <h2>Host an event</h2>
          <form className="form-stack" onSubmit={submitEvent}>
            <label className="form-field"><span>Event title</span><input className="field-control" name="title" required maxLength={180} /></label>
            <label className="form-field"><span>Description</span><textarea className="field-control field-textarea" name="description" rows={4} required maxLength={10000} /></label>
            <div className="form-two-col">
              <label className="form-field"><span>Starts</span><input className="field-control" type="datetime-local" name="starts_at" required /></label>
              <label className="form-field"><span>Ends</span><input className="field-control" type="datetime-local" name="ends_at" required /></label>
            </div>
            <p className="form-help">Times are saved as UTC and shown in your timezone. Current zone: {timeZone}.</p>
            <div className="form-two-col">
              <label className="form-field"><span>Location</span><input className="field-control" name="location" maxLength={200} placeholder="Campus or city" /></label>
              <label className="form-field"><span>Capacity <small>(optional)</small></span><input className="field-control" type="number" name="capacity" min="1" max="10000" /></label>
            </div>
            <label className="form-field"><span>Online meeting link <small>(HTTPS)</small></span><input className="field-control" type="url" name="meeting_url" pattern="https://.*" placeholder="https://…" /></label>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? "Publishing…" : "Publish event"}</Button>
          </form>
        </CardContent>
      </Card>

      <section className="feature-section" aria-labelledby="events-heading">
        <div className="feature-results-heading"><h2 id="events-heading">Upcoming events</h2><span>{items.length}{events.hasNextPage ? "+" : ""} found</span></div>
        {events.isLoading ? <LoadingState label="Loading events" /> : events.isError ? (
          <RetryState title="Couldn’t load events" onRetry={() => void events.refetch()} />
        ) : items.length ? (
          <>
            <div className="phase-two-card-list">
              {items.map((item) => {
                const isGoing = item.my_rsvp === "going";
                const isFull = item.capacity !== null && (item.going_count ?? 0) >= item.capacity;
                return <Card key={item.id}><CardContent className="event-card">
                  <div className="event-date-tile"><strong>{formatLocalDate(item.starts_at, "d")}</strong><span>{formatLocalDate(item.starts_at, "MMM")}</span></div>
                  <div className="event-main">
                    <span className="eyebrow">{formatLocalDate(item.starts_at, "EEE, d MMM · h:mm a", timeZone)} – {formatLocalDate(item.ends_at, "h:mm a", timeZone)}</span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <div className="event-details">
                      {item.location && <span><MapPin size={15} />{item.location}</span>}
                      <span><UsersRound size={15} />{item.going_count ?? 0}{item.capacity ? ` / ${item.capacity}` : ""} going</span>
                    </div>
                    {item.meeting_url && <a className="profile-external-link" href={item.meeting_url} target="_blank" rel="noreferrer">Online event link</a>}
                  </div>
                  <div className="event-actions">
                    <Button disabled={rsvp.isPending || (isFull && !isGoing)} onClick={() => rsvp.mutate({ id: item.id, status: isGoing ? "cancelled" : "going" })}>
                      {isGoing ? "Cancel RSVP" : isFull ? "Event full" : "I'm going"}
                    </Button>
                    {!isGoing && <Button variant="outline" disabled={rsvp.isPending || item.my_rsvp === "interested"} onClick={() => rsvp.mutate({ id: item.id, status: "interested" })}>
                      {item.my_rsvp === "interested" ? "Interested" : "Interested"}
                    </Button>}
                  </div>
                </CardContent></Card>;
              })}
            </div>
            {events.hasNextPage && <Button variant="outline" onClick={() => void events.fetchNextPage()} disabled={events.isFetchingNextPage}>{events.isFetchingNextPage ? "Loading…" : "Load more events"}</Button>}
          </>
        ) : <EmptyState title="No upcoming events" message="When PEC members publish events, they’ll appear here." />}
      </section>
    </div>
  );
}
