"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, BriefcaseBusiness, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ReportDialog } from "@/components/features/report-dialog";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMyProfile } from "@/lib/api/auth";
import { applyToReferral, listReferrals } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

const applySchema = z.object({ note: z.string().max(3000) });
type ApplyValues = z.infer<typeof applySchema>;

export default function ReferralDetailPage() {
  const { id } = useParams<{ id: string }>();
  const referrals = useInfiniteQuery({
    queryKey: ["referrals", "detail", id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listReferrals({ limit: 100, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const referral = referrals.data?.pages.flatMap((page) => page.items).find((item) => item.id === id);
  const form = useForm<ApplyValues>({ resolver: zodResolver(applySchema), defaultValues: { note: "" } });
  const note = useWatch({ control: form.control, name: "note" });
  const application = useMutation({
    mutationFn: (values: ApplyValues) => applyToReferral(id, values),
    onSuccess: () => {
      form.reset();
      toast.success("Your application was submitted.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not submit your application."),
  });

  if (referrals.isLoading || profile.isLoading) return <LoadingState label="Loading referral details" />;
  if (referrals.isError || profile.isError) return <RetryState title="We couldn’t load this opportunity" onRetry={() => {
    void referrals.refetch();
    void profile.refetch();
  }} />;
  if (!referral && referrals.hasNextPage) return <div className="feature-page"><EmptyState title="Looking for this opportunity" message="This opportunity isn’t in the first results page. Load more to continue." action={<Button variant="outline" onClick={() => void referrals.fetchNextPage()}>Load more</Button>} /></div>;
  if (!referral) return <EmptyState title="Opportunity not found" message="This referral may have closed or been removed." />;
  const eligibility = z.record(z.string(), z.unknown()).safeParse(referral.eligibility);

  return (
    <div className="feature-page">
      <Button asChild variant="ghost" className="back-link"><Link href="/referrals"><ArrowLeft /> Back to opportunities</Link></Button>
      <Card><CardContent className="referral-detail">
        <span className="eyebrow">{referral.job_type === "internship" ? "Internship" : "Full-time"} · {referral.status}</span>
        <h1>{referral.role_title}</h1>
        <h2><BriefcaseBusiness size={19} />{referral.company}</h2>
        <div className="member-card-details">{referral.location && <span><MapPin size={15} />{referral.location}</span>}{referral.work_mode && <span>{referral.work_mode}</span>}{referral.deadline && <span>Apply by {formatLocalDate(`${referral.deadline}T12:00:00Z`)}</span>}{referral.slots_available !== null && <span>{referral.slots_available} slots</span>}</div>
        <section className="member-profile-section"><h2>About the opportunity</h2><p>{referral.description}</p></section>
        {eligibility.success && Object.keys(eligibility.data).length > 0 && (
          <section className="member-profile-section"><h2>Eligibility</h2><pre className="safe-json">{JSON.stringify(eligibility.data, null, 2)}</pre></section>
        )}
        {referral.author_id === profile.data?.id ? (
          <Button asChild variant="outline"><Link href={`/referrals/${referral.id}/applicants`}>View applicants</Link></Button>
        ) : referral.status !== "open" ? (
          <EmptyState title="Applications are closed" message="This opportunity is no longer accepting applications." />
        ) : referral.apply_method === "external_link" && referral.external_url ? (
          <Button asChild><a href={referral.external_url} target="_blank" rel="noreferrer">Continue to application</a></Button>
        ) : referral.apply_method === "email" ? (
          <p className="inline-alert">The backend does not return an application email address yet. Please contact the referral author through your existing PEC network.</p>
        ) : referral.status === "open" ? (
          <form className="form-stack application-form" onSubmit={form.handleSubmit((values) => application.mutate(values))}>
            <label className="form-field"><span>Note to the referrer</span><textarea className="field-control field-textarea" rows={5} maxLength={3000} placeholder="Share a brief introduction and why you’re interested." {...form.register("note")} />
              <small className="form-help character-count">{note.length}/3000</small>
            </label>
            <p className="form-help">Resume upload is not available because the backend has no resume-upload endpoint. Your application will be submitted without a resume.</p>
            <Button type="submit" disabled={application.isPending}>{application.isPending ? "Submitting…" : "Submit application"}</Button>
          </form>
        ) : <EmptyState title="Applications are closed" message="This opportunity is no longer accepting applications." />}
        <ReportDialog targetType="referral" targetId={referral.id} />
      </CardContent></Card>
    </div>
  );
}
