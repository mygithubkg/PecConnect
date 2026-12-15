"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { listReferralApplications, listReferrals, updateReferralApplication } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

export default function ReferralApplicantsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const referrals = useInfiniteQuery({
    queryKey: ["referrals", "detail", id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listReferrals({ limit: 100, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const applications = useQuery({
    queryKey: ["referrals", id, "applications"],
    queryFn: () => listReferralApplications(id),
    enabled: Boolean(referrals.data),
  });
  const updateStatus = useMutation({
    mutationFn: ({ applicationId, status }: { applicationId: string; status: "shortlisted" | "referred" | "rejected" }) =>
      updateReferralApplication(id, applicationId, status),
    onMutate: async ({ applicationId, status }) => {
      const key = ["referrals", id, "applications"];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (current: Awaited<ReturnType<typeof listReferralApplications>> | undefined) => current && ({
        ...current,
        items: current.items.map((item) => item.id === applicationId ? { ...item, status } : item),
      }));
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(["referrals", id, "applications"], context.previous);
      toast.error(error instanceof ApiError ? error.message : "Could not update applicant status.");
    },
    onSuccess: () => toast.success("Applicant status updated."),
    onSettled: async () => queryClient.invalidateQueries({ queryKey: ["referrals", id, "applications"] }),
  });
  const referral = referrals.data?.pages.flatMap((page) => page.items).find((item) => item.id === id);

  if (referrals.isLoading || (Boolean(referrals.data) && applications.isLoading)) return <LoadingState label="Loading referral applicants" />;
  if (referrals.isError || applications.isError) return <RetryState title="We couldn’t load applicants" onRetry={() => {
    void referrals.refetch();
    void applications.refetch();
  }} />;
  if (!referral && referrals.hasNextPage) return <div className="feature-page"><EmptyState title="Opportunity not found yet" message="Load more opportunities to find the post." action={<Button onClick={() => void referrals.fetchNextPage()}>Load more</Button>} /></div>;
  if (!referral) return <EmptyState title="Opportunity not found" message="This opportunity may have been removed." />;

  const applicants = applications.data?.items ?? [];
  return (
    <div className="feature-page">
      <Button asChild variant="ghost" className="back-link"><Link href={`/referrals/${id}`}><ArrowLeft /> Back to opportunity</Link></Button>
      <header className="feature-heading"><div><span className="eyebrow">{referral.company}</span><h1>Applicants</h1><p>{referral.role_title} · {applicants.length} applications</p></div></header>
      {applicants.length === 0 ? <EmptyState title="No applications yet" message="Applications will appear here when members apply." /> : (
        <div className="applicant-list">
          {applicants.map((applicant) => (
            <Card key={applicant.id}><CardContent className="applicant-card">
              <div className="applicant-heading"><span className="avatar-large" aria-hidden="true"><UserRound /></span><div><strong>PEC member</strong><small>Applied {formatLocalDate(applicant.created_at)}</small></div><span className={`referral-status referral-status-${applicant.status}`}>{applicant.status.replaceAll("_", " ")}</span></div>
              <p>{applicant.note || "No application note provided."}</p>
              {applicant.resume_url && <small className="form-help">A resume is attached, but the backend does not provide a signed download URL.</small>}
              <div className="applicant-actions">
                <Button variant="outline" disabled={updateStatus.isPending || applicant.status === "shortlisted"} onClick={() => updateStatus.mutate({ applicationId: applicant.id, status: "shortlisted" })}>Shortlist</Button>
                <Button disabled={updateStatus.isPending || applicant.status === "referred"} onClick={() => updateStatus.mutate({ applicationId: applicant.id, status: "referred" })}>Mark referred</Button>
                <Button variant="ghost" disabled={updateStatus.isPending || applicant.status === "rejected"} onClick={() => updateStatus.mutate({ applicationId: applicant.id, status: "rejected" })}>Reject</Button>
              </div>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
