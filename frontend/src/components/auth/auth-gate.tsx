"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/app-shell";
import { ApiError } from "@/lib/api/client";
import { getMyConsents, getMyProfile } from "@/lib/api/auth";
import { getAccessRedirect, getAccessRoute, isGateRoute } from "@/features/auth/guard";
import { LoadingState, RetryState } from "@/components/ui/states";

const termsVersion = process.env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0";
const privacyVersion = process.env.NEXT_PUBLIC_PRIVACY_VERSION ?? "1.0";

function isAccountStatusError(error: unknown): error is ApiError {
  return error instanceof ApiError && ["ACCOUNT_SUSPENDED", "ACCOUNT_BANNED"].includes(error.code);
}

export function AuthGate({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const consents = useQuery({
    queryKey: ["me", "consents"],
    queryFn: getMyConsents,
  });
  const hasCurrentConsents = consents.data?.items.some((item) =>
    item.document_type === "terms" && item.version === termsVersion,
  ) && consents.data?.items.some((item) =>
    item.document_type === "privacy" && item.version === privacyVersion,
  );
  const profile = useQuery({
    queryKey: ["me", "profile"],
    queryFn: getMyProfile,
    enabled: Boolean(hasCurrentConsents),
  });

  const nextRoute = consents.data && !hasCurrentConsents
    ? getAccessRoute(null, consents.data.items, termsVersion, privacyVersion)
    : consents.data && profile.data
      ? getAccessRoute(profile.data, consents.data.items, termsVersion, privacyVersion)
      : null;
  const accessRedirect = getAccessRedirect(pathname, nextRoute);
  const statusError = profile.error ?? consents.error;
  const accountStatus = isAccountStatusError(statusError);
  const isUnauthenticated = statusError instanceof ApiError && statusError.status === 401;
  const hasError = Boolean(statusError) && !accountStatus && !isUnauthenticated;

  useEffect(() => {
    if (isUnauthenticated) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (accountStatus && pathname !== "/account-status" && pathname !== "/appeals") {
      router.replace(`/account-status?status=${statusError.code === "ACCOUNT_BANNED" ? "banned" : "suspended"}`);
      return;
    }
    if (!accountStatus && pathname === "/appeals" && nextRoute === "/home") return;
    if (profile.error instanceof ApiError && profile.error.code === "CONSENT_REQUIRED" && pathname !== "/onboarding/consent") {
      router.replace("/onboarding/consent");
      return;
    }
    if (accessRedirect) router.replace(accessRedirect);
  }, [accessRedirect, accountStatus, isUnauthenticated, nextRoute, pathname, profile.error, router, statusError]);

  if (accountStatus && (pathname === "/account-status" || pathname === "/appeals")) return children;
  if (hasError) {
    return <RetryState title="We couldn’t verify your access" onRetry={() => {
      void consents.refetch();
      void profile.refetch();
    }} />;
  }
  if (consents.isLoading || (!hasCurrentConsents && !consents.data) || (hasCurrentConsents && profile.isLoading)) {
    return <LoadingState label="Checking your PEC Connect access" />;
  }
  if (!nextRoute) return <LoadingState label="Preparing your secure workspace" />;
  if (pathname === "/appeals" && profile.data && nextRoute === "/home") return <AppShell profile={profile.data}>{children}</AppShell>;
  if (accessRedirect) return <LoadingState label="Taking you to the next step" />;
  if (isGateRoute(pathname)) return children;

  if (profile.data) return <AppShell profile={profile.data}>{children}</AppShell>;
  return <LoadingState label="Loading your profile" />;
}
