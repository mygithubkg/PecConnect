"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BookOpenCheck, HeartHandshake, Search, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { createExperience, listExperiences, markExperienceHelpful } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

export default function ExperiencesPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState({ q: "", category: "" as "" | "placement" | "interview" });
  const experiences = useInfiniteQuery({
    queryKey: ["experiences", query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listExperiences({
      q: query.q || undefined,
      category: query.category || undefined,
      cursor: pageParam,
    }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const create = useMutation({
    mutationFn: createExperience,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["experiences"] });
      toast.success("Your experience has been shared.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not share this experience."),
  });
  const helpful = useMutation({
    mutationFn: markExperienceHelpful,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["experiences"] });
      toast.success("Marked as helpful.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not mark this experience helpful."),
  });
  const items = experiences.data?.pages.flatMap((page) => page.items) ?? [];

  function submitExperience(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    create.mutate({
      category: values.get("category") === "interview" ? "interview" : "placement",
      company: String(values.get("company") ?? "").trim(),
      role_title: String(values.get("role_title") ?? "").trim(),
      title: String(values.get("title") ?? "").trim(),
      body: String(values.get("body") ?? "").trim(),
      tags: String(values.get("tags") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
      is_anonymous: values.get("is_anonymous") === "on",
    }, { onSuccess: () => form.reset() });
  }

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Knowledge from PEC alumni and students</span><h1>Placement & interview experiences</h1><p>Share what the process was like and help the next PEC candidate prepare.</p></div>
        <span className="feature-heading-icon"><BookOpenCheck /></span>
      </header>

      <Card className="phase-two-form-card">
        <CardContent>
          <h2>Share an experience</h2>
          <p className="form-help">Keep details respectful and avoid posting confidential interview questions or private contact information.</p>
          <form className="form-stack" onSubmit={submitExperience}>
            <div className="form-two-col">
              <label className="form-field"><span>Experience type</span><select className="field-control" name="category"><option value="placement">Placement</option><option value="interview">Interview</option></select></label>
              <label className="form-field"><span>Company</span><input className="field-control" name="company" required maxLength={160} /></label>
            </div>
            <label className="form-field"><span>Role</span><input className="field-control" name="role_title" required maxLength={160} /></label>
            <label className="form-field"><span>Title</span><input className="field-control" name="title" required maxLength={180} placeholder="e.g. What helped me prepare for the final round" /></label>
            <label className="form-field"><span>Your experience and advice</span><textarea className="field-control field-textarea" name="body" required minLength={20} maxLength={12000} rows={6} placeholder="Describe the stages, preparation, and advice you would share." /></label>
            <label className="form-field"><span>Tags <small>(comma separated)</small></span><input className="field-control" name="tags" maxLength={500} placeholder="internship, coding, interview" /></label>
            <label className="toggle-choice"><span><strong>Share anonymously</strong><small>Your name and photo will be hidden on the experience card.</small></span><input type="checkbox" name="is_anonymous" /></label>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? "Sharing…" : "Share experience"}</Button>
          </form>
        </CardContent>
      </Card>

      <section className="feature-section" aria-labelledby="experiences-heading">
        <div className="feature-results-heading">
          <h2 id="experiences-heading">Community experiences</h2>
          <form className="phase-two-filter" onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            setQuery({
              q: String(values.get("q") ?? "").trim(),
              category: values.get("category") === "placement" || values.get("category") === "interview" ? values.get("category") as "placement" | "interview" : "",
            });
          }}>
            <label className="sr-only" htmlFor="experience-search">Search experiences</label>
            <input id="experience-search" className="field-control" name="q" placeholder="Search company or topic" defaultValue={query.q} />
            <label className="sr-only" htmlFor="experience-category">Filter experience type</label>
            <select id="experience-category" className="field-control" name="category" defaultValue={query.category}><option value="">All types</option><option value="placement">Placement</option><option value="interview">Interview</option></select>
            <Button type="submit" variant="outline"><Search /> Search</Button>
          </form>
        </div>
        {experiences.isLoading ? <LoadingState label="Loading placement and interview experiences" /> : experiences.isError ? (
          <RetryState title="Couldn’t load experiences" onRetry={() => void experiences.refetch()} />
        ) : items.length ? (
          <>
            <div className="phase-two-card-list">
              {items.map((experience) => <Card key={experience.id}><CardContent className="experience-card">
                <div className="experience-meta"><span className="eyebrow">{experience.category === "placement" ? "Placement" : "Interview"} · {experience.company} · {experience.role_title}</span><time dateTime={experience.created_at}>{formatLocalDate(experience.created_at, "d MMM yyyy")}</time></div>
                <h3>{experience.title}</h3>
                <p className="experience-body">{experience.body}</p>
                {experience.tags.length > 0 && <div className="member-tags">{experience.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
                <div className="experience-footer">
                  <span>{experience.is_anonymous ? "PEC member" : experience.author_name || "PEC member"}</span>
                  <Button variant="outline" size="sm" disabled={experience.my_helpful || helpful.isPending} onClick={() => helpful.mutate(experience.id)}>
                    <ThumbsUp /> Helpful ({experience.helpful_count})
                  </Button>
                </div>
              </CardContent></Card>)}
            </div>
            {experiences.hasNextPage && <Button variant="outline" onClick={() => void experiences.fetchNextPage()} disabled={experiences.isFetchingNextPage}>{experiences.isFetchingNextPage ? "Loading…" : "Load more experiences"}</Button>}
          </>
        ) : <EmptyState title="No experiences found" message="Try another search, or share the first experience with the PEC community." action={<Button variant="outline" onClick={() => document.querySelector<HTMLFormElement>(".phase-two-form-card form")?.scrollIntoView({ behavior: "smooth" })}><HeartHandshake /> Share an experience</Button>} />}
      </section>
    </div>
  );
}
