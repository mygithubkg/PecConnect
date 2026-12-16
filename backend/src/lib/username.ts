import type { SupabaseClient } from "@supabase/supabase-js";
import { appCache } from "@/lib/cache";
import { ApiError } from "@/lib/errors";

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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * Generates a LinkedIn-style lowercase hyphenated slug from a member's full name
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

type DirectoryIdentityRow = {
  id: string;
  full_name: string | null;
  created_at?: string;
};

type SlugIndex = {
  idToUsername: Map<string, string>;
  usernameToId: Map<string, string>;
};

export async function getDirectorySlugIndex(
  supabase: SupabaseClient,
  viewerId: string,
): Promise<SlugIndex> {
  return appCache.getOrSet(`slug-index:${viewerId}`, 30_000, async () => {
    const { data, error } = await supabase
      .from("member_directory")
      .select("id,full_name,created_at")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      throw new ApiError(500, "DIRECTORY_INDEX_FAILED", "Unable to resolve member usernames");
    }

    const rows = (data ?? []) as DirectoryIdentityRow[];
    const idToUsername = new Map<string, string>();
    const usernameToId = new Map<string, string>();
    const counts = new Map<string, number>();

    for (const row of rows) {
      const base = toBaseUsername(row.full_name);
      if (!base) {
        idToUsername.set(row.id, row.id);
        usernameToId.set(row.id, row.id);
        continue;
      }

      const seen = counts.get(base) ?? 0;
      const candidate = seen === 0 ? base : `${base}-${seen + 1}`;
      counts.set(base, seen + 1);

      // Guard against rare collision with an already-assigned suffixed slug
      let uniqueSlug = candidate;
      let nextSuffix = seen + 2;
      while (usernameToId.has(uniqueSlug)) {
        uniqueSlug = `${base}-${nextSuffix++}`;
      }

      idToUsername.set(row.id, uniqueSlug);
      usernameToId.set(uniqueSlug, row.id);
    }

    return { idToUsername, usernameToId };
  });
}

export async function resolveMemberId(
  supabase: SupabaseClient,
  viewerId: string,
  idOrUsername: string,
): Promise<string | null> {
  const cleaned = decodeURIComponent(idOrUsername).trim().toLowerCase();
  if (!cleaned) return null;
  if (isUuid(cleaned)) return cleaned;

  const index = await getDirectorySlugIndex(supabase, viewerId);
  return index.usernameToId.get(cleaned) ?? null;
}

export async function attachUsernames<T extends { id: string; full_name?: string | null }>(
  supabase: SupabaseClient,
  viewerId: string,
  items: T[],
): Promise<Array<T & { username: string }>> {
  if (!items.length) return [];
  const index = await getDirectorySlugIndex(supabase, viewerId);
  return items.map((item) => ({
    ...item,
    username: index.idToUsername.get(item.id) || toBaseUsername(item.full_name) || item.id,
  }));
}
