"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, ArrowRight, CheckCircle2, FileCheck2, MailCheck, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, RetryState } from "@/components/ui/states";
import { getVerificationRequests, sendVerificationCode, submitVerificationRequest, verifyEmailCode } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

const emailSchema = z.object({ email: z.string().email("Enter a valid email address.") });
const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") });
const manualSchema = z.object({
  full_name: z.string().trim().min(1, "Enter your full name.").max(120),
  roll_number: z.string().trim().min(2, "Enter your PEC roll number.").max(40),
  degree: z.string().trim().min(1, "Enter your degree.").max(100),
  branch: z.string().trim().min(1, "Enter your branch.").max(100),
  admission_year: z.number().int().min(1950).max(2100),
  graduation_year: z.number().int().min(1950).max(2100),
}).refine((value) => value.graduation_year >= value.admission_year, {
  path: ["graduation_year"],
  message: "Graduation year must not precede admission year.",
});

type ManualForm = z.infer<typeof manualSchema>;

function FieldError({ children }: Readonly<{ children?: string }>) {
  return children ? <small className="field-error" role="alert">{children}</small> : null;
}

export default function VerifyPage() {
  const [selectedMethod, setSelectedMethod] = useState<"email" | "manual" | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofError, setProofError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const queryClient = useQueryClient();
  const requests = useQuery({
    queryKey: ["verification", "requests"],
    queryFn: getVerificationRequests,
    retry: 1,
  });
  const emailForm = useForm<z.infer<typeof emailSchema>>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });
  const codeForm = useForm<z.infer<typeof codeSchema>>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: "" },
  });
  const manualForm = useForm<ManualForm>({
    resolver: zodResolver(manualSchema),
    defaultValues: { full_name: "", roll_number: "", degree: "", branch: "" },
  });

  const sendCode = useMutation({ mutationFn: sendVerificationCode });
  const verifyCode = useMutation({ mutationFn: ({ email, code }: { email: string; code: string }) => verifyEmailCode(email, code) });
  const submitRequest = useMutation({ mutationFn: submitVerificationRequest });

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  async function onSendCode(values: z.infer<typeof emailSchema>) {
    try {
      await sendCode.mutateAsync(values.email);
      setCodeSent(true);
      setCountdown(45);
      toast.success("Verification code sent. Check your PEC inbox.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "We couldn’t send your verification code.");
    }
  }

  async function onVerifyCode(values: z.infer<typeof codeSchema>) {
    const email = emailForm.getValues("email");
    try {
      await verifyCode.mutateAsync({ email, code: values.code });
      await queryClient.invalidateQueries({ queryKey: ["me", "profile"] });
      toast.success("Your PEC email is verified.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "We couldn’t verify that code.");
    }
  }

  async function onSubmitManual(values: ManualForm) {
    try {
      await submitRequest.mutateAsync(values);
      await queryClient.invalidateQueries({ queryKey: ["verification", "requests"] });
      setSubmitted(true);
      toast.success("Your verification request was submitted.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "We couldn’t submit your request.");
    }
  }

  function onProofFile(file: File | undefined) {
    setProofError("");
    setProofFile(null);
    if (!file) return;
    const allowedTypes = ["application/pdf", "image/jpeg", "image/png"];
    if (!allowedTypes.includes(file.type)) {
      setProofError("Choose a PDF, JPEG, or PNG file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setProofError("Files must be 10 MB or smaller.");
      return;
    }
    setProofFile(file);
  }

  const latestRequest = requests.data?.items[0];
  const pendingRequest = requests.data?.items.find((item) => item.status === "pending");

  return (
    <main className="gate-page verify-page">
      <header className="gate-brand">
        <span className="brand-lockup"><span className="brand-mark" aria-hidden="true">P</span><span><strong>PEC Connect</strong><small>Alumni network</small></span></span>
      </header>
      <div className="gate-intro">
        <span className="eyebrow">PEC member verification</span>
        <h1 className="page-heading">A trusted network starts with knowing we’re PEC.</h1>
        <p className="page-subheading">Choose the option that works for you. Your details are used only to confirm your connection to PEC.</p>
      </div>

      {pendingRequest && (
        <Card className="verification-status-card">
          <CardContent>
            <span className="state-icon state-icon-pending"><FileCheck2 size={21} /></span>
            <div>
              <span className="eyebrow">Manual verification</span>
              <h2>Your request is in review</h2>
              <p>Submitted {formatLocalDate(pendingRequest.created_at)}. We’ll update your status when a reviewer makes a decision.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {!pendingRequest && latestRequest?.status === "rejected" && (
        <div className="inline-alert" role="status">
          Your last request was not approved{latestRequest.decision_reason ? `: ${latestRequest.decision_reason}` : "."}
          {" "}You can submit a corrected request below.
        </div>
      )}

      {submitted && pendingRequest ? (
        <EmptyState
          title="Request submitted"
          message="Your request is now with the PEC Connect verification team."
        />
      ) : (
        <div className="verification-options">
          <Card className={`verification-option ${selectedMethod === "email" ? "verification-option-selected" : ""}`}>
            <CardHeader>
              <span className="verification-icon"><MailCheck size={21} /></span>
              <span className="eyebrow">Fastest option</span>
              <h2>I have a PEC email</h2>
              <p>We’ll send a one-time code to your approved PEC email address.</p>
            </CardHeader>
            <CardContent>
              {selectedMethod !== "email" ? (
                <Button variant="outline" size="lg" className="full-button" onClick={() => setSelectedMethod("email")}>
                  Verify with email <ArrowRight />
                </Button>
              ) : (
                <div className="verification-form-wrap">
                  {!codeSent ? (
                    <form className="form-stack" onSubmit={emailForm.handleSubmit(onSendCode)}>
                      <label className="form-field">
                        <span>PEC email address</span>
                        <input className="field-control" type="email" autoComplete="email" placeholder="you@pec.edu.in" {...emailForm.register("email")} />
                        <FieldError>{emailForm.formState.errors.email?.message}</FieldError>
                      </label>
                      <Button type="submit" size="lg" className="full-button" disabled={sendCode.isPending}>
                        {sendCode.isPending ? "Sending code…" : "Send verification code"}
                      </Button>
                    </form>
                  ) : (
                    <form className="form-stack" onSubmit={codeForm.handleSubmit(onVerifyCode)}>
                      <p className="form-help">Enter the 6-digit code sent to <strong>{emailForm.getValues("email")}</strong>. It expires after 10 minutes.</p>
                      <label className="form-field">
                        <span>Verification code</span>
                        <input className="field-control code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" {...codeForm.register("code")} />
                        <FieldError>{codeForm.formState.errors.code?.message}</FieldError>
                      </label>
                      <Button type="submit" size="lg" className="full-button" disabled={verifyCode.isPending}>
                        {verifyCode.isPending ? "Checking code…" : "Verify email"}
                      </Button>
                      <Button type="button" variant="ghost" disabled={countdown > 0 || sendCode.isPending} onClick={() => void onSendCode({ email: emailForm.getValues("email") })}>
                        {countdown > 0 ? `Resend code in ${countdown}s` : "Resend code"}
                      </Button>
                      <button type="button" className="text-link" onClick={() => { setCodeSent(false); codeForm.reset(); }}>
                        <ArrowLeft size={14} /> Use a different email
                      </button>
                    </form>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className={`verification-option ${selectedMethod === "manual" ? "verification-option-selected" : ""}`}>
            <CardHeader>
              <span className="verification-icon verification-icon-accent"><ShieldCheck size={21} /></span>
              <span className="eyebrow">For alumni</span>
              <h2>I no longer have a PEC email</h2>
              <p>Submit your PEC details for a manual review by an administrator.</p>
            </CardHeader>
            <CardContent>
              {selectedMethod !== "manual" ? (
                <Button variant="outline" size="lg" className="full-button" onClick={() => setSelectedMethod("manual")}>
                  Request manual review <ArrowRight />
                </Button>
              ) : (
                submitted && latestRequest?.status === "pending" ? (
                  <EmptyState title="Request submitted" message="You can return to this page to check its status." />
                ) : (
                  <form className="form-stack" onSubmit={manualForm.handleSubmit(onSubmitManual)}>
                    <label className="form-field">
                      <span>Full name</span>
                      <input className="field-control" autoComplete="name" {...manualForm.register("full_name")} />
                      <FieldError>{manualForm.formState.errors.full_name?.message}</FieldError>
                    </label>
                    <label className="form-field">
                      <span>PEC roll number</span>
                      <input className="field-control" {...manualForm.register("roll_number")} />
                      <FieldError>{manualForm.formState.errors.roll_number?.message}</FieldError>
                    </label>
                    <div className="form-two-col">
                      <label className="form-field">
                        <span>Degree</span>
                        <input className="field-control" placeholder="B.Tech" {...manualForm.register("degree")} />
                        <FieldError>{manualForm.formState.errors.degree?.message}</FieldError>
                      </label>
                      <label className="form-field">
                        <span>Branch</span>
                        <input className="field-control" placeholder="Computer Science" {...manualForm.register("branch")} />
                        <FieldError>{manualForm.formState.errors.branch?.message}</FieldError>
                      </label>
                    </div>
                    <div className="form-two-col">
                      <label className="form-field">
                        <span>Admission year</span>
                        <input className="field-control" type="number" min="1950" max="2100" {...manualForm.register("admission_year", { valueAsNumber: true })} />
                        <FieldError>{manualForm.formState.errors.admission_year?.message}</FieldError>
                      </label>
                      <label className="form-field">
                        <span>Graduation year</span>
                        <input className="field-control" type="number" min="1950" max="2100" {...manualForm.register("graduation_year", { valueAsNumber: true })} />
                        <FieldError>{manualForm.formState.errors.graduation_year?.message}</FieldError>
                      </label>
                    </div>
                    <label className="form-field">
                      <span>Optional proof document</span>
                      <input className="field-control file-input" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => onProofFile(event.currentTarget.files?.[0])} />
                      <small className="form-help">PDF, JPEG, or PNG · Up to 10 MB. Files are checked on this device.</small>
                      <FieldError>{proofError}</FieldError>
                      {proofFile && <small className="field-warning">{proofFile.name} is valid, but file upload is not available yet. Remove it to submit without proof.</small>}
                    </label>
                    <Button type="submit" size="lg" className="full-button" disabled={submitRequest.isPending || Boolean(proofFile)}>
                      {submitRequest.isPending ? "Submitting request…" : "Submit for review"}
                    </Button>
                  </form>
                )
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <Card className="verification-why">
        <CardContent>
          <span className="verification-icon"><CheckCircle2 size={20} /></span>
          <div>
            <h2>Why verification?</h2>
            <p>Membership verification keeps conversations and introductions within a trusted PEC community. Your roll number is not shown on your public member profile.</p>
          </div>
        </CardContent>
      </Card>
      {requests.isError && (
        <RetryState
          title="We couldn’t load your earlier requests"
          message="You can retry loading them or continue with a new verification request."
          onRetry={() => void requests.refetch()}
        />
      )}
    </main>
  );
}
