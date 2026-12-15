"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, ArrowRight, BookOpenText, MessageCircleQuestion, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import {
  createPost,
  joinCommunity,
  leaveCommunity,
  listCommunities,
  listCommunityMembers,
  listPosts,
} from "@/lib/api/workspace";
import { getMyProfile } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

const questionSchema = z.object({
  title: z.string().trim().min(1, "Add a question title.").max(200),
  body: z.string().trim().min(1, "Add some details.").max(20000),
  tags: z.string().max(400),
  is_anonymous: z.boolean(),
});
type QuestionValues = z.infer<typeof questionSchema>;

export default function CommunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"questions" | "members" | "about">("questions");
  const [composerOpen, setComposerOpen] = useState(false);
  const [joinedOverride, setJoinedOverride] = useState<boolean | null>(null);
  const communities = useQuery({ queryKey: ["communities"], queryFn: listCommunities });
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const community = communities.data?.items.find((item) => item.id === id);
  const members = useInfiniteQuery({
    queryKey: ["communities", id, "members"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listCommunityMembers(id, { cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: activeTab === "members",
  });
  const posts = useInfiniteQuery({
    queryKey: ["posts", "community", id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listPosts({ community_id: id, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: activeTab === "questions",
  });
  const join = useMutation({
    mutationFn: () => joinCommunity(id),
    onSuccess: async () => {
      setJoinedOverride(true);
      await queryClient.invalidateQueries({ queryKey: ["communities", id, "members"] });
      toast.success("You joined the community.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not join this community."),
  });
  const leave = useMutation({
    mutationFn: () => leaveCommunity(id),
    onSuccess: async () => {
      setJoinedOverride(false);
      await queryClient.invalidateQueries({ queryKey: ["communities", id, "members"] });
      toast.success("You left the community.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not leave this community."),
  });
  const questionForm = useForm<QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: { title: "", body: "", tags: "", is_anonymous: false },
  });
  const createQuestion = useMutation({
    mutationFn: (values: QuestionValues) => createPost({
      community_id: id,
      title: values.title,
      body: values.body,
      tags: values.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 10),
      is_anonymous: values.is_anonymous,
    }),
    onSuccess: async () => {
      questionForm.reset();
      setComposerOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["posts", "community", id] });
      toast.success("Your question was posted.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not post your question."),
  });

  if (communities.isLoading || profile.isLoading) return <LoadingState label="Loading community" />;
  if (communities.isError || profile.isError) {
    return <RetryState title="We couldn’t load this community" onRetry={() => {
      void communities.refetch();
      void profile.refetch();
    }} />;
  }
  if (!community) return <EmptyState title="Community not found" message="This community may have been archived." />;

  const membershipItems = members.data?.pages.flatMap((page) => page.items) ?? [];
  const isMember = joinedOverride ?? membershipItems.some((item) => item.user_id === profile.data?.id);
  const postItems = posts.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="feature-page">
      <Button asChild variant="ghost" className="back-link"><Link href="/communities"><ArrowLeft /> All communities</Link></Button>
      <header className="community-detail-header card-surface">
        <div><span className="community-type">{community.type.replaceAll("_", " ")}</span><h1>{community.name}</h1><p>{community.description || "A community for PEC members to connect and share."}</p></div>
        <Button
          variant={isMember ? "outline" : "default"}
          disabled={join.isPending || leave.isPending}
          onClick={() => isMember ? leave.mutate() : join.mutate()}
        >
          {isMember ? "Leave community" : "Join community"}
        </Button>
      </header>
      <nav className="feature-tabs" aria-label="Community sections">
        <button type="button" className={activeTab === "questions" ? "feature-tab feature-tab-active" : "feature-tab"} onClick={() => setActiveTab("questions")}><MessageCircleQuestion /> Questions</button>
        <button type="button" className={activeTab === "members" ? "feature-tab feature-tab-active" : "feature-tab"} onClick={() => setActiveTab("members")}><UsersRound /> Members</button>
        <button type="button" className={activeTab === "about" ? "feature-tab feature-tab-active" : "feature-tab"} onClick={() => setActiveTab("about")}><BookOpenText /> About</button>
      </nav>

      {activeTab === "questions" && (
        <section className="feature-section">
          <div className="feature-results-heading"><h2>Community questions</h2><Button onClick={() => setComposerOpen((open) => !open)}>{composerOpen ? "Close editor" : "Ask a question"}</Button></div>
          {composerOpen && (
            <Card className="question-composer">
              <CardHeader><h3>Ask the community</h3><p>Share enough context to help members give a useful answer. Basic Markdown is accepted; raw HTML is not rendered.</p></CardHeader>
              <CardContent>
                <form className="form-stack" onSubmit={questionForm.handleSubmit((values) => createQuestion.mutate(values))}>
                  <label className="form-field"><span>Title</span><input className="field-control" maxLength={200} {...questionForm.register("title")} />{questionForm.formState.errors.title?.message && <small className="field-error">{questionForm.formState.errors.title.message}</small>}</label>
                  <label className="form-field"><span>Details</span><textarea className="field-control field-textarea" rows={6} maxLength={20000} {...questionForm.register("body")} />{questionForm.formState.errors.body?.message && <small className="field-error">{questionForm.formState.errors.body.message}</small>}<small className="form-help">Markdown preview is plain text to prevent unsafe HTML.</small></label>
                  <label className="form-field"><span>Tags</span><input className="field-control" placeholder="Comma-separated topics" {...questionForm.register("tags")} /></label>
                  <label className="toggle-choice"><span><strong>Post anonymously</strong><small>Other members won’t see your name on this question.</small></span><input type="checkbox" {...questionForm.register("is_anonymous")} /></label>
                  <Button type="submit" disabled={createQuestion.isPending}>{createQuestion.isPending ? "Posting…" : "Post question"}</Button>
                </form>
              </CardContent>
            </Card>
          )}
          {posts.isLoading ? <LoadingState label="Loading community questions" /> : posts.isError ? (
            <RetryState title="We couldn’t load questions" onRetry={() => void posts.refetch()} />
          ) : postItems.length === 0 ? (
            <EmptyState title="No questions yet" message="Start a conversation by asking the first question." />
          ) : (
            <div className="question-list">
              {postItems.map((post) => (
                <Link key={post.id} href={`/communities/${id}/questions/${post.id}`} className="question-card card-surface">
                  <span className="eyebrow">{post.is_anonymous ? "Anonymous member" : "Community question"}</span>
                  <h3>{post.title}</h3>
                  <p>{post.body}</p>
                  <span className="question-meta">{post.tags.join(" · ") || "No tags"} <ArrowRight size={15} /></span>
                </Link>
              ))}
            </div>
          )}
          {posts.hasNextPage && <Button variant="outline" className="load-more-button" onClick={() => void posts.fetchNextPage()} disabled={posts.isFetchingNextPage}>{posts.isFetchingNextPage ? "Loading…" : "Load more questions"}</Button>}
        </section>
      )}

      {activeTab === "members" && (
        <section className="feature-section">
          <div className="feature-results-heading"><h2>Members</h2><span>{membershipItems.length}{members.hasNextPage ? "+" : ""} loaded</span></div>
          {members.isLoading ? <LoadingState label="Loading community members" /> : members.isError ? (
            <RetryState title="We couldn’t load the member list" onRetry={() => void members.refetch()} />
          ) : membershipItems.length === 0 ? (
            <EmptyState title="No member list available" message="Join the community to take part in conversations." />
          ) : (
            <Card><CardContent className="membership-list">
              {membershipItems.map((item) => <div key={item.user_id}><span className="membership-avatar" aria-hidden="true">{item.user_id.slice(0, 1).toUpperCase()}</span><span className="membership-id">PEC member · {item.user_id.slice(0, 8)}</span><span className="membership-role">{item.role}</span></div>)}
              <p className="form-help">The backend currently returns member IDs and roles, not privacy-filtered member profiles.</p>
            </CardContent></Card>
          )}
          {members.hasNextPage && <Button variant="outline" className="load-more-button" onClick={() => void members.fetchNextPage()} disabled={members.isFetchingNextPage}>{members.isFetchingNextPage ? "Loading…" : <>Load more members <ArrowRight /></>}</Button>}
        </section>
      )}

      {activeTab === "about" && (
        <Card><CardContent className="community-about">
          <span className="eyebrow">About this community</span>
          <p>{community.description || "No description has been added."}</p>
          <dl><div><dt>Type</dt><dd>{community.type.replaceAll("_", " ")}</dd></div><div><dt>Visibility</dt><dd>{community.visibility === "private" ? "Private" : "Verified PEC members"}</dd></div><div><dt>Created</dt><dd>{new Date(community.created_at).toLocaleDateString()}</dd></div></dl>
        </CardContent></Card>
      )}
    </div>
  );
}
