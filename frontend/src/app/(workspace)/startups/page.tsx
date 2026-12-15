"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowUpRight, Lightbulb, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { createStartup, listStartups } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";

const stages = [
  ["idea", "Idea"],
  ["pre_seed", "Pre-seed"],
  ["seed", "Seed"],
  ["series_a", "Series A"],
  ["growth", "Growth"],
  ["bootstrapped", "Bootstrapped"],
] as const;

export default function StartupsPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ q: "", industry: "", stage: "" as "" | (typeof stages)[number][0] });
  const startups = useInfiniteQuery({
    queryKey: ["startups", filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listStartups({
      q: filters.q || undefined,
      industry: filters.industry || undefined,
      stage: filters.stage || undefined,
      cursor: pageParam,
    }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const create = useMutation({
    mutationFn: createStartup,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["startups"] });
      toast.success("Your startup is now listed.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not list your startup."),
  });
  const items = startups.data?.pages.flatMap((page) => page.items) ?? [];

  function submitStartup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    create.mutate({
      name: String(values.get("name") ?? "").trim(),
      tagline: String(values.get("tagline") ?? "").trim(),
      description: String(values.get("description") ?? "").trim(),
      industry: String(values.get("industry") ?? "").trim(),
      stage: String(values.get("stage") ?? "idea") as (typeof stages)[number][0],
      location: String(values.get("location") ?? "").trim() || null,
      website: String(values.get("website") ?? "").trim() || null,
      looking_for: String(values.get("looking_for") ?? "").split(",").map((item) => item.trim()).filter(Boolean),
      is_listed: values.get("is_listed") === "on",
    }, { onSuccess: () => form.reset() });
  }

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">PEC founders and operators</span><h1>Startup directory</h1><p>Discover ventures founded by PEC members and find ways to support them.</p></div>
        <span className="feature-heading-icon"><Lightbulb /></span>
      </header>

      <Card className="phase-two-form-card">
        <CardContent>
          <h2>List your startup</h2>
          <form className="form-stack" onSubmit={submitStartup}>
            <div className="form-two-col">
              <label className="form-field"><span>Startup name</span><input className="field-control" name="name" required maxLength={160} /></label>
              <label className="form-field"><span>Industry</span><input className="field-control" name="industry" required maxLength={100} /></label>
            </div>
            <label className="form-field"><span>Tagline</span><input className="field-control" name="tagline" required maxLength={200} placeholder="What are you building?" /></label>
            <label className="form-field"><span>Description</span><textarea className="field-control field-textarea" name="description" rows={4} required minLength={20} maxLength={5000} /></label>
            <div className="form-two-col">
              <label className="form-field"><span>Stage</span><select className="field-control" name="stage">{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="form-field"><span>Location</span><input className="field-control" name="location" maxLength={120} /></label>
            </div>
            <label className="form-field"><span>Website <small>(HTTPS URL)</small></span><input className="field-control" name="website" type="url" pattern="https://.*" placeholder="https://example.com" /></label>
            <label className="form-field"><span>What are you looking for? <small>(comma separated)</small></span><input className="field-control" name="looking_for" maxLength={700} placeholder="Co-founder, design feedback, pilot customers" /></label>
            <label className="toggle-choice"><span><strong>Show this listing in the directory</strong><small>You can unlist it later by editing your startup profile.</small></span><input type="checkbox" name="is_listed" defaultChecked /></label>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? "Publishing…" : "Publish startup"}</Button>
          </form>
        </CardContent>
      </Card>

      <section className="feature-section" aria-labelledby="startup-directory-heading">
        <div className="feature-results-heading">
          <h2 id="startup-directory-heading">PEC ventures</h2>
          <form className="phase-two-filter" onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            setFilters({
              q: String(values.get("q") ?? "").trim(),
              industry: String(values.get("industry") ?? "").trim(),
              stage: stages.some(([value]) => value === values.get("stage")) ? values.get("stage") as (typeof stages)[number][0] : "",
            });
          }}>
            <label className="sr-only" htmlFor="startup-search">Search startups</label><input id="startup-search" className="field-control" name="q" placeholder="Search name" defaultValue={filters.q} />
            <label className="sr-only" htmlFor="startup-industry">Filter by industry</label><input id="startup-industry" className="field-control" name="industry" placeholder="Industry" defaultValue={filters.industry} />
            <label className="sr-only" htmlFor="startup-stage">Filter by stage</label><select id="startup-stage" className="field-control" name="stage" defaultValue={filters.stage}><option value="">All stages</option>{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <Button type="submit" variant="outline"><Search /> Filter</Button>
          </form>
        </div>
        {startups.isLoading ? <LoadingState label="Loading PEC startups" /> : startups.isError ? (
          <RetryState title="Couldn’t load startups" onRetry={() => void startups.refetch()} />
        ) : items.length ? (
          <>
            <div className="phase-two-card-grid">
              {items.map((startup) => <Card key={startup.id}><CardContent className="startup-card">
                <span className="eyebrow">{startup.industry} · {stages.find(([value]) => value === startup.stage)?.[1]}</span>
                <h3>{startup.name}</h3>
                <p className="startup-tagline">{startup.tagline}</p>
                <p>{startup.description}</p>
                <div className="member-tags">{startup.location && <span>{startup.location}</span>}{startup.looking_for.map((item) => <span key={item}>{item}</span>)}</div>
                <div className="startup-footer"><span>Founded by {startup.founder_name || "PEC member"}</span>{startup.website && <a href={startup.website} target="_blank" rel="noreferrer">Visit website <ArrowUpRight size={15} /></a>}</div>
              </CardContent></Card>)}
            </div>
            {startups.hasNextPage && <Button variant="outline" onClick={() => void startups.fetchNextPage()} disabled={startups.isFetchingNextPage}>{startups.isFetchingNextPage ? "Loading…" : "Load more startups"}</Button>}
          </>
        ) : <EmptyState title="No startups found" message="Try a different search or be the first PEC founder to list a venture." />}
      </section>
    </div>
  );
}
