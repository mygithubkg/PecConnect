import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/ui/states";
import { LoginContent } from "./login-content";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to the private PEC Connect community.",
  robots: { index: true, follow: true },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="gate-page"><LoadingState label="Loading sign-in" /></main>}>
      <LoginContent />
    </Suspense>
  );
}
