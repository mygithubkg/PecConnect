"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { acceptBothConsents } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

const consentFormSchema = z.object({
  terms: z.boolean().refine(Boolean, "Please accept the Terms to continue."),
  privacy: z.boolean().refine(Boolean, "Please accept the Privacy Notice to continue."),
});

type ConsentFormValues = z.infer<typeof consentFormSchema>;
const termsVersion = process.env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0";
const privacyVersion = process.env.NEXT_PUBLIC_PRIVACY_VERSION ?? "1.0";

export default function ConsentPage() {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ConsentFormValues>({
    resolver: zodResolver(consentFormSchema),
    defaultValues: { terms: false, privacy: false },
  });

  async function onSubmit() {
    try {
      await acceptBothConsents(termsVersion, privacyVersion);
      await queryClient.invalidateQueries({ queryKey: ["me", "consents"] });
      toast.success("Your consent has been saved.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "We couldn’t save your consent.");
    }
  }

  return (
    <main className="gate-page">
      <header className="gate-brand">
        <Link href="/home" className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span><strong>PEC Connect</strong><small>Alumni network</small></span>
        </Link>
      </header>
      <Card className="gate-card consent-card">
        <CardHeader>
          <span className="step-pill">First, a quick check-in</span>
          <h1 className="page-heading">A community built on trust.</h1>
          <p className="page-subheading">Please review and accept the current terms to continue.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="consent-form">
            <label className="consent-choice">
              <input type="checkbox" {...register("terms")} aria-describedby="terms-description terms-error" />
              <span>
                <strong>I agree to the Terms of Use</strong>
                <small id="terms-description">Version {termsVersion} · <Link href="/terms" target="_blank">Read the terms</Link></small>
                {errors.terms && <small id="terms-error" className="field-error" role="alert">{errors.terms.message}</small>}
              </span>
            </label>
            <label className="consent-choice">
              <input type="checkbox" {...register("privacy")} aria-describedby="privacy-description privacy-error" />
              <span>
                <strong>I acknowledge the Privacy Notice</strong>
                <small id="privacy-description">Version {privacyVersion} · <Link href="/privacy" target="_blank">Read the privacy notice</Link></small>
                {errors.privacy && <small id="privacy-error" className="field-error" role="alert">{errors.privacy.message}</small>}
              </span>
            </label>
            <Button type="submit" size="lg" disabled={isSubmitting} className="gate-submit">
              {isSubmitting ? "Saving your choices…" : "Accept and continue"}
            </Button>
          </form>
        </CardContent>
      </Card>
      <p className="gate-footnote">Your consent is recorded with your account and can be reviewed in Settings.</p>
    </main>
  );
}
