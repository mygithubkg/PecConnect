/**
 * Generates a LinkedIn-style lowercase hyphenated username slug from full name
 * without random numbers.
 */
export function toBaseUsername(fullName: string | null | undefined): string {
  return (fullName ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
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
  return `/user/${encodeURIComponent(memberProfileSlug(member))}`;
}
