"use client";

import { useSearchParams } from "next/navigation";
import { LoginForm } from "@/features/auth/components/login-form";

export function LoginContent() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : "/home";
  return <LoginForm nextPath={safeNext} callbackFailed={searchParams.get("error") === "callback"} />;
}
