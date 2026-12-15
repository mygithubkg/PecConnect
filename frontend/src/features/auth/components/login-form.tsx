"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

export function LoginForm({
  nextPath,
  callbackFailed,
}: Readonly<{ nextPath: string; callbackFailed: boolean }>) {
  const [provider, setProvider] = useState<"google" | "linkedin_oidc" | null>(null);
  const router = useRouter();

  async function signInWith(selectedProvider: "google" | "linkedin_oidc") {
    setProvider(selectedProvider);
    try {
      const supabase = createBrowserSupabaseClient();
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", nextPath);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: selectedProvider,
        options: { redirectTo: callback.toString() },
      });
      if (error) throw error;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to start sign in.");
      setProvider(null);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-layout">
        <div className="auth-story">
          <Link href="/login" className="brand-lockup" aria-label="PEC Connect sign in">
            <span className="brand-mark" aria-hidden="true">P</span>
            <span><strong>PEC Connect</strong><small>Alumni network</small></span>
          </Link>
          <div className="auth-story-copy">
            <span className="eyebrow">One PEC community</span>
            <h1>Good to see you again.</h1>
            <p>A private place to find your people, share what you know, and keep PEC connections going.</p>
            <div className="auth-trust-note">
              <ShieldCheck size={19} aria-hidden="true" />
              <span>Only verified PEC students and alumni can join.</span>
            </div>
          </div>
          <div className="auth-story-orbit" aria-hidden="true">
            <span /><span /><span /><span />
          </div>
        </div>

        <div className="auth-card card-surface">
          <div>
            <span className="eyebrow">Welcome back</span>
            <h2>Sign in to your community</h2>
            <p>Use a trusted account to continue securely.</p>
          </div>
          {callbackFailed && (
            <div className="inline-alert" role="alert">
              We couldn’t complete that sign-in. Please try again.
            </div>
          )}
          <div className="provider-buttons">
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={provider !== null}
              onClick={() => void signInWith("google")}
              className="provider-button"
            >
              <span className="provider-logo provider-google" aria-hidden="true">G</span>
              {provider === "google" ? "Connecting to Google…" : "Continue with Google"}
              <ArrowRight className="provider-arrow" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={provider !== null}
              onClick={() => void signInWith("linkedin_oidc")}
              className="provider-button"
            >
              <span className="provider-logo provider-linkedin" aria-hidden="true">in</span>
              {provider === "linkedin_oidc" ? "Connecting to LinkedIn…" : "Continue with LinkedIn"}
              <ArrowRight className="provider-arrow" aria-hidden="true" />
            </Button>
          </div>
          <div className="auth-divider"><span>PEC students and alumni only</span></div>
          <p className="auth-explainer">
            Sign in with your <strong>@pec.edu.in</strong> Google account for instant verification.
            Alumni without a PEC email can request manual verification after signing in.
          </p>
          <p className="auth-legal">
            By continuing, you agree to our <Link href="/terms">Terms</Link> and
            {" "}<Link href="/privacy">Privacy Notice</Link>.
          </p>
          <button type="button" className="auth-back" onClick={() => router.refresh()}>
            Having trouble signing in?
          </button>
        </div>
      </section>
      <footer className="auth-footer">
        <span>PEC Connect is an independent community experience for PEC students and alumni.</span>
        <div><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link></div>
      </footer>
    </main>
  );
}
