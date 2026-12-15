"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/client";
import { listMyAppeals, submitAppeal } from "@/lib/api/workspace";
import { formatLocalDate } from "@/lib/dates";

const appealFormSchema = z.object({
  moderation_action_id: z.string().uuid("Enter a valid moderation action ID."),
  reason: z.string().trim().min(10, "Please provide at least 10 characters.").max(3000),
});
type AppealValues = z.infer<typeof appealFormSchema>;

function AppealsView() {
  const searchParams = useSearchParams();
  const restricted = searchParams.get("status") === "banned" || searchParams.get("status") === "suspended";
  const queryClient = useQueryClient();
  const appeals = useQuery({ queryKey: ["moderation", "appeals"], queryFn: listMyAppeals, enabled: !restricted });
  const form = useForm<AppealValues>({
    resolver: zodResolver(appealFormSchema),
    defaultValues: { moderation_action_id: "", reason: "" },
  });
  const submit = useMutation({
    mutationFn: submitAppeal,
    onSuccess: async () => {
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["moderation", "appeals"] });
      toast.success("Your appeal was submitted.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not submit your appeal."),
  });

  if (restricted) {
    return (
      <main className="gate-page">
        <Card className="gate-card"><CardHeader><span className="eyebrow">Appeal options</span><h1 className="page-heading">Appeal submission isn’t available for this account yet.</h1><p className="page-subheading">The backend blocks suspended and banned accounts from its appeal endpoints. Please contact the PEC Connect administrators using the support channel you received with your account notice.</p></CardHeader></Card>
      </main>
    );
  }
  if (appeals.isLoading) return <LoadingState label="Loading your appeals" />;
  if (appeals.isError) return <RetryState title="We couldn’t load your appeals" onRetry={() => void appeals.refetch()} />;

  const items = appeals.data?.items ?? [];
  return (
    <div className="feature-page">
      <header className="feature-heading"><div><span className="eyebrow">Moderation and appeals</span><h1>My reports and notices</h1><p>Review your appeal history or submit an appeal for a moderation action.</p></div></header>
      <Card><CardHeader><h2>Submit an appeal</h2><p>You’ll need the moderation action ID from your account notice.</p></CardHeader><CardContent className="settings-card-content">
        <form className="form-stack" onSubmit={form.handleSubmit((values) => submit.mutate(values))}>
          <label className="form-field"><span>Moderation action ID</span><input className="field-control" placeholder="UUID from your notice" {...form.register("moderation_action_id")} />{form.formState.errors.moderation_action_id?.message && <small className="field-error" role="alert">{form.formState.errors.moderation_action_id.message}</small>}</label>
          <label className="form-field"><span>Why are you appealing?</span><textarea className="field-control field-textarea" rows={5} maxLength={3000} {...form.register("reason")} />{form.formState.errors.reason?.message && <small className="field-error" role="alert">{form.formState.errors.reason.message}</small>}</label>
          <Button type="submit" disabled={submit.isPending}>{submit.isPending ? "Submitting appeal…" : "Submit appeal"}</Button>
        </form>
      </CardContent></Card>
      <section className="feature-section"><div className="feature-results-heading"><h2>Appeal history</h2><span>{items.length}</span></div>
        {items.length === 0 ? <EmptyState title="No appeals yet" message="Appeals you submit will appear here." /> : items.map((item) => <Card key={item.id}><CardContent className="appeal-card"><div><strong>{item.status.replaceAll("_", " ")}</strong><small>Action {item.moderation_action_id} · submitted {formatLocalDate(item.created_at)}</small></div><p>{item.reason}</p>{item.decision_note && <p className="form-help">{item.decision_note}</p>}</CardContent></Card>)}
      </section>
      <EmptyState title="My report history isn’t available yet" message="The backend doesn’t provide an endpoint to list reports you’ve submitted or moderation notices against your content." />
    </div>
  );
}

export default function AppealsContent() {
  return <Suspense fallback={<LoadingState label="Loading appeal options" />}><AppealsView /></Suspense>;
}
