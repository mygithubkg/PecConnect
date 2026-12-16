"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { listLeaderboard } from "@/lib/api/workspace";
import { memberProfileHref } from "@/lib/username";

export default function LeaderboardPage() {
  const [period, setPeriod] = useState<"all_time" | "this_month">("all_time");
  const leaderboard = useQuery({
    queryKey: ["leaderboard", period],
    queryFn: () => listLeaderboard({ period }),
  });

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Recognition through contribution</span><h1>Community leaderboard</h1><p>Reputation is earned by sharing experiences, answering questions, and supporting PEC peers.</p></div>
        <span className="feature-heading-icon"><Trophy /></span>
      </header>
      <div className="phase-two-tabs" role="tablist" aria-label="Leaderboard period">
        <button type="button" role="tab" aria-selected={period === "all_time"} onClick={() => setPeriod("all_time")}>All time</button>
        <button type="button" role="tab" aria-selected={period === "this_month"} onClick={() => setPeriod("this_month")}>This month</button>
      </div>
      <p className="form-help">Points are awarded once for eligible actions. Monthly ranking counts points earned during the current UTC calendar month.</p>
      {leaderboard.isLoading ? <LoadingState label="Loading leaderboard" /> : leaderboard.isError ? (
        <RetryState title="Couldn’t load the leaderboard" onRetry={() => void leaderboard.refetch()} />
      ) : leaderboard.data?.items.length ? (
        <Card><CardContent className="leaderboard-list">
          {leaderboard.data.items.map((entry) => <Link className="leaderboard-entry" href={memberProfileHref({ id: entry.user_id, full_name: entry.full_name, username: entry.username })} key={entry.user_id}>
            <span className={`leaderboard-position leaderboard-position-${entry.position}`}>{entry.position <= 3 ? <Trophy size={17} /> : `#${entry.position}`}</span>
            <MemberAvatar src={entry.avatar_url} name={entry.full_name} size={40} />
            <strong>{entry.full_name || "PEC member"}</strong>
            <span className="leaderboard-score"><Award size={16} />{entry.score} pts</span>
          </Link>)}
        </CardContent></Card>
      ) : <EmptyState title="No points have been earned yet" message="Share an experience, answer a community question, or host a PEC event to get the leaderboard started." action={<Button asChild variant="outline"><Link href="/experiences">Explore experiences</Link></Button>} />}
    </div>
  );
}
