const RESERVED_USERNAMES = new Set([
  "account-status",
  "admin",
  "api",
  "appeals",
  "auth",
  "communities",
  "directory",
  "docs",
  "events",
  "experiences",
  "health",
  "home",
  "introductions",
  "leaderboard",
  "login",
  "members",
  "mentors",
  "notifications",
  "onboarding",
  "privacy",
  "referrals",
  "resume-reviews",
  "settings",
  "startups",
  "terms",
  "verify",
]);

/**
 * Generates a LinkedIn-style lowercase hyphenated username slug from full name
 * without random numbers.
 */
export function toBaseUsername(fullName: string | null | undefined): string {
  const normalized = (fullName ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalized) return "";
  return RESERVED_USERNAMES.has(normalized) ? `${normalized}-pec` : normalized;
}

export function memberProfileSlug(member: {
  id: string;
  full_name?: string | null;
  username?: string | null;
}): string {
  const slug = member.username?.trim() || toBaseUsername(member.full_name);
  return slug || member.id;
}

export function memberProfileHref(member: {
  id: string;
  full_name?: string | null;
  username?: string | null;
}): string {
  return `/${encodeURIComponent(memberProfileSlug(member))}`;
}
