"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FileCheck2, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMyProfile } from "@/lib/api/auth";
import {
  cancelResumeReview,
  claimResumeReview,
  completeResumeReview,
  createResumeReview,
  getResumeReviewUrl,
  listResumeReviews,
  uploadResume,
} from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

const maxFileSize = 10 * 1024 * 1024;
const allowedTypes = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export default function ResumeReviewsPage() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<"mine" | "open">("mine");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [documentLink, setDocumentLink] = useState<{ id: string; url: string } | null>(null);
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const requests = useQuery({
    queryKey: ["resume-reviews", view],
    queryFn: () => listResumeReviews(view),
  });
  const invalidate = async () => queryClient.invalidateQueries({ queryKey: ["resume-reviews"] });
  const createRequest = useMutation({
    mutationFn: async ({ resume, requestMessage }: { resume: File; requestMessage: string }) => {
      const uploaded = await uploadResume(resume);
      return createResumeReview({ resume_path: uploaded.resume_path, request_message: requestMessage });
    },
    onSuccess: async () => {
      setFile(null);
      setMessage("");
      await invalidate();
      toast.success("Your resume review request has been submitted.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not submit the resume-review request."),
  });
  const claim = useMutation({
    mutationFn: claimResumeReview,
    onSuccess: async () => {
      setView("mine");
      await invalidate();
      toast.success("You’re now assigned to this resume review.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not claim this request."),
  });
  const complete = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => completeResumeReview(id, text),
    onSuccess: async () => {
      await invalidate();
      toast.success("Your review feedback has been sent.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save your review."),
  });
  const cancel = useMutation({
    mutationFn: cancelResumeReview,
    onSuccess: async () => {
      await invalidate();
      toast.success("Your unclaimed request has been cancelled.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not cancel this request."),
  });
  const openDocument = useMutation({
    mutationFn: getResumeReviewUrl,
    onSuccess: (result, id) => setDocumentLink({ id, url: result.url }),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not open this resume securely."),
  });

  function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      toast.error("Choose a PDF or DOCX resume first.");
      return;
    }
    if (!allowedTypes.has(file.type)) {
      toast.error("Resume must be a PDF or DOCX file.");
      return;
    }
    if (file.size < 1 || file.size > maxFileSize) {
      toast.error("Resume must be smaller than 10 MiB.");
      return;
    }
    createRequest.mutate({ resume: file, requestMessage: message.trim() });
  }

  const rows = requests.data?.items ?? [];
  const loading = profile.isLoading || requests.isLoading;
  const loadError = profile.error ?? requests.error;

  return (
    <div className="feature-page">
      <header className="feature-heading">
        <div><span className="eyebrow">Peer support</span><h1>Resume reviews</h1><p>Request thoughtful feedback on your resume or volunteer to review one for a PEC member.</p></div>
        <span className="feature-heading-icon"><FileCheck2 /></span>
      </header>

      <Card className="phase-two-form-card">
        <CardContent>
          <h2>Request a resume review</h2>
          <p className="form-help">PDF and DOCX only; maximum file size 10 MiB. Resumes are stored privately and are only downloadable by you and your assigned reviewer.</p>
          <form className="form-stack" onSubmit={submitRequest}>
            <label className="form-field"><span>Resume file</span><input className="field-control" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
            {file && <small className="form-help">{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MiB</small>}
            <label className="form-field"><span>What feedback would help? <small>(optional)</small></span><textarea className="field-control field-textarea" rows={3} maxLength={3000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="For example: clarity of project impact, internship targeting, or overall structure." /></label>
            <small className="form-help character-count">{message.length}/3000</small>
            <Button type="submit" disabled={createRequest.isPending}>{createRequest.isPending ? "Uploading securely…" : "Submit review request"}</Button>
          </form>
        </CardContent>
      </Card>

      <div className="phase-two-tabs" role="tablist" aria-label="Resume reviews">
        <button type="button" role="tab" aria-selected={view === "mine"} onClick={() => setView("mine")}>My reviews</button>
        <button type="button" role="tab" aria-selected={view === "open"} onClick={() => setView("open")}>Requests to review</button>
      </div>
      {documentLink && <p className="resume-document-link"><FileText size={17} /> Secure link ready: <a href={documentLink.url} target="_blank" rel="noreferrer">Open resume</a> <button type="button" onClick={() => setDocumentLink(null)}>Dismiss</button></p>}
      {loading ? <LoadingState label="Loading resume-review requests" /> : loadError ? (
        <RetryState title="Couldn’t load resume reviews" onRetry={() => {
          void profile.refetch();
          void requests.refetch();
        }} />
      ) : rows.length ? (
        <div className="phase-two-card-list">
          {rows.map((row) => {
            const isRequester = row.requester_id === profile.data?.id;
            const isReviewer = row.reviewer_id === profile.data?.id;
            return <Card key={row.id}><CardContent className="resume-review-card">
              <div className="experience-meta"><span className="eyebrow">{view === "open" ? "Available request" : isRequester ? "Your request" : "Review assigned to you"}</span><span className={`status-pill status-${row.status}`}>{row.status}</span></div>
              <p>{row.request_message || "No specific feedback request provided."}</p>
              <small className="form-help">{isRequester ? `Reviewer: ${row.reviewer_name || (row.status === "requested" ? "Waiting for a volunteer" : "PEC member")}` : `Requested by ${row.requester_name}`} · {formatLocalDate(row.created_at, "d MMM yyyy")}</small>
              <div className="resume-review-actions">
                {view === "open" && <Button disabled={claim.isPending} onClick={() => claim.mutate(row.id)}>{claim.isPending ? "Claiming…" : "Claim review"}</Button>}
                {view === "mine" && row.status !== "cancelled" && <Button variant="outline" disabled={openDocument.isPending} onClick={() => openDocument.mutate(row.id)}>{openDocument.isPending ? "Preparing link…" : "Get secure resume link"}</Button>}
                {view === "mine" && isRequester && row.status === "requested" && <Button variant="ghost" disabled={cancel.isPending} onClick={() => cancel.mutate(row.id)}>Cancel request</Button>}
              </div>
              {view === "mine" && isReviewer && row.status === "claimed" && (
                <form className="form-stack" onSubmit={(event) => {
                  event.preventDefault();
                  const text = feedback[row.id]?.trim() ?? "";
                  if (text.length < 20) {
                    toast.error("Feedback must be at least 20 characters.");
                    return;
                  }
                  complete.mutate({ id: row.id, text });
                }}>
                  <label className="form-field"><span>Review feedback</span><textarea className="field-control field-textarea" rows={4} maxLength={5000} minLength={20} required value={feedback[row.id] ?? ""} onChange={(event) => setFeedback((previous) => ({ ...previous, [row.id]: event.target.value }))} /></label>
                  <Button type="submit" disabled={complete.isPending}>{complete.isPending ? "Sending…" : "Send review feedback"}</Button>
                </form>
              )}
              {row.status === "completed" && row.feedback && <section className="resume-feedback"><h3>Reviewer feedback</h3><p>{row.feedback}</p></section>}
            </CardContent></Card>;
          })}
        </div>
      ) : <EmptyState title={view === "mine" ? "No resume reviews yet" : "No open requests"} message={view === "mine" ? "Submit a resume for private feedback, or volunteer to review another member’s resume." : "New requests from PEC members will appear here."} />}
    </div>
  );
}
