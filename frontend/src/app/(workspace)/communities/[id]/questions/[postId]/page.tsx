"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ReportDialog } from "@/components/features/report-dialog";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMyProfile } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  acceptAnswer,
  createComment,
  getPost,
  listComments,
  markHelpful,
  removeHelpful,
} from "@/lib/api/workspace";

const answerSchema = z.object({ body: z.string().trim().min(1, "Write an answer first.").max(10000) });
type AnswerValues = z.infer<typeof answerSchema>;

export default function QuestionDetailPage() {
  const { id, postId } = useParams<{ id: string; postId: string }>();
  const queryClient = useQueryClient();
  const [markedHelpful, setMarkedHelpful] = useState<Set<string>>(() => new Set());
  const post = useQuery({ queryKey: ["posts", postId], queryFn: () => getPost(postId) });
  const comments = useQuery({ queryKey: ["posts", postId, "comments"], queryFn: () => listComments(postId) });
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const answerForm = useForm<AnswerValues>({ resolver: zodResolver(answerSchema), defaultValues: { body: "" } });
  const answer = useMutation({
    mutationFn: (values: AnswerValues) => createComment(postId, { body: values.body }),
    onSuccess: async () => {
      answerForm.reset();
      await queryClient.invalidateQueries({ queryKey: ["posts", postId, "comments"] });
      toast.success("Your answer was added.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not add your answer."),
  });
  const helpful = useMutation({
    mutationFn: ({ commentId, marked }: { commentId: string; marked: boolean }) =>
      marked ? removeHelpful(commentId) : markHelpful(commentId),
    onMutate: async ({ commentId, marked }) => {
      const key = ["posts", postId, "comments"];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (current: Awaited<ReturnType<typeof listComments>> | undefined) => {
        if (!current) return current;
        return {
          ...current,
          items: current.items.map((item) => item.id === commentId
            ? { ...item, helpful_count: Math.max(0, item.helpful_count + (marked ? -1 : 1)) }
            : item),
        };
      });
      setMarkedHelpful((current) => {
        const next = new Set(current);
        if (marked) next.delete(commentId);
        else next.add(commentId);
        return next;
      });
      return { previous, commentId, marked };
    },
    onError: (error, variables, context) => {
      if (context?.previous) queryClient.setQueryData(["posts", postId, "comments"], context.previous);
      setMarkedHelpful((current) => {
        const next = new Set(current);
        if (context?.marked) next.add(variables.commentId);
        else next.delete(variables.commentId);
        return next;
      });
      toast.error(error instanceof ApiError ? error.message : "Could not update your helpful mark.");
    },
    onSettled: async () => queryClient.invalidateQueries({ queryKey: ["posts", postId, "comments"] }),
  });
  const accept = useMutation({
    mutationFn: (commentId: string) => acceptAnswer(postId, commentId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["posts", postId] }),
        queryClient.invalidateQueries({ queryKey: ["posts", postId, "comments"] }),
      ]);
      toast.success("Answer accepted.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not accept this answer."),
  });

  if (post.isLoading || comments.isLoading || profile.isLoading) return <LoadingState label="Loading question and answers" />;
  if (post.isError || comments.isError || profile.isError) {
    return <RetryState title="We couldn’t load this conversation" onRetry={() => {
      void post.refetch();
      void comments.refetch();
      void profile.refetch();
    }} />;
  }
  if (!post.data) return <EmptyState title="Question not found" message="This question may have been removed." />;
  const question = post.data;
  const commentItems = comments.data?.items ?? [];
  const isAuthor = question.author_id === profile.data?.id;

  return (
    <div className="feature-page">
      <Button asChild variant="ghost" className="back-link"><Link href={`/communities/${id}`}><ArrowLeft /> Back to community</Link></Button>
      <article className="question-detail card-surface">
        <span className="eyebrow">{question.is_anonymous ? "Anonymous member" : "Community question"}</span>
        <h1>{question.title}</h1>
        <p className="question-body">{question.body}</p>
        <div className="member-tags">{question.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
        <span className="form-help">{new Date(question.created_at).toLocaleString()}</span>
        <ReportDialog targetType="post" targetId={question.id} />
      </article>
      <section className="answers-section">
        <div className="feature-results-heading"><h2>Answers</h2><span>{commentItems.length}</span></div>
        {commentItems.length === 0 ? (
          <EmptyState title="No answers yet" message="Share your experience to help this member." />
        ) : (
          <div className="answer-list">
            {commentItems.map((item) => {
              const isAccepted = item.id === question.accepted_answer_id;
              const hasMarked = markedHelpful.has(item.id);
              return (
                <Card key={item.id} className={isAccepted ? "answer-card answer-accepted" : "answer-card"}>
                  <CardContent>
                    <p className="question-body">{item.body}</p>
                    <div className="answer-actions">
                      {isAccepted && <span className="accepted-label"><CheckCircle2 size={16} /> Accepted answer</span>}
                      <Button type="button" variant="ghost" size="sm" aria-pressed={hasMarked} disabled={helpful.isPending} onClick={() => helpful.mutate({ commentId: item.id, marked: hasMarked })}>
                        <ThumbsUp size={15} />{hasMarked ? "Marked helpful" : "Mark helpful"} · {item.helpful_count}
                      </Button>
                      {isAuthor && !isAccepted && <Button type="button" variant="outline" size="sm" disabled={accept.isPending} onClick={() => accept.mutate(item.id)}>Accept answer</Button>}
                      <ReportDialog targetType="comment" targetId={item.id} />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
      <Card className="answer-composer">
        <CardContent>
          <h2>Add an answer</h2>
          <form className="form-stack" onSubmit={answerForm.handleSubmit((values) => answer.mutate(values))}>
            <label className="form-field"><span>Your answer</span><textarea className="field-control field-textarea" rows={5} maxLength={10000} {...answerForm.register("body")} />
              {answerForm.formState.errors.body?.message && <small className="field-error" role="alert">{answerForm.formState.errors.body.message}</small>}
            </label>
            <Button type="submit" disabled={answer.isPending}>{answer.isPending ? "Posting…" : "Post answer"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
