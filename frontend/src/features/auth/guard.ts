import type { Profile } from "@/lib/api/models";
import type { ConsentRecord } from "@/features/auth/types";

export type AccessRoute =
  | "/onboarding/consent"
  | "/verify"
  | "/onboarding"
  | "/home";

export function getAccessRedirect(
  pathname: string,
  nextRoute: AccessRoute | null,
): AccessRoute | null {
  if (!nextRoute) return null;
  if (nextRoute === "/home") return isGateRoute(pathname) ? "/home" : null;
  return pathname === nextRoute ? null : nextRoute;
}

export function getAccessRoute(
  profile: Profile | null,
  consents: ConsentRecord[],
  requiredTermsVersion: string,
  requiredPrivacyVersion: string,
): AccessRoute {
  const termsAccepted = consents.some((item) =>
    item.document_type === "terms" && item.version === requiredTermsVersion,
  );
  const privacyAccepted = consents.some((item) =>
    item.document_type === "privacy" && item.version === requiredPrivacyVersion,
  );
  if (!termsAccepted || !privacyAccepted) return "/onboarding/consent";
  if (!profile?.is_verified) return "/verify";
  if (!profile.onboarding_completed) return "/onboarding";
  return "/home";
}

export function isGateRoute(pathname: string): boolean {
  return pathname === "/onboarding/consent" || pathname === "/verify" ||
    pathname === "/onboarding" || pathname === "/account-status";
}
