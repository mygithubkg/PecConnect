"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessageCircleQuestion, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { listCommunities } from "@/lib/api/workspace";

export default function CommunitiesPage() {
  const communities = useQuery({ queryKey: ["communities"], queryFn: listCommunities });
  if (communities.isLoading) return <LoadingState label="Loading communities" />;
  if (communities.isError) return <RetryState title="We couldn’t load communities" onRetry={() => void communities.refetch()} />;
  const items = communities.data?.items ?? [];

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Learn and share together</span><h1>Communities</h1><p>Find a group around a shared branch, interest, or career path.</p></div>
        <span className="feature-heading-icon"><UsersRound /></span>
      </header>
      {items.length === 0 ? (
        <EmptyState title="Communities are getting started" message="There aren’t any communities to show yet. Check back soon." />
      ) : (
        <div className="community-grid">
          {items.map((community) => (
            <Card key={community.id} className="community-card">
              <CardHeader>
                <span className="community-type">{community.type.replaceAll("_", " ")}</span>
                <h2>{community.name}</h2>
                <p>{community.description || "A place for PEC members to connect and share."}</p>
              </CardHeader>
              <CardContent>
                <span className="community-visibility">{community.visibility === "private" ? "Private community" : "Verified PEC members"}</span>
                <Button asChild variant="outline"><Link href={`/communities/${community.id}`}>Open community <ArrowRight /></Link></Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Card className="community-prompt">
        <CardContent><MessageCircleQuestion /><div><strong>Have a question for the network?</strong><p>Join a community to browse questions and share what you know.</p></div></CardContent>
      </Card>
    </div>
  );
}
