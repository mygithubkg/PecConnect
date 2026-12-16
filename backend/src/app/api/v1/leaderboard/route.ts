import { withAuth } from "@/lib/auth";
import { appCache } from "@/lib/cache";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { getDirectorySlugIndex, toBaseUsername } from "@/lib/username";
import { leaderboardQuerySchema } from "@/schemas/phase-two";

export const GET = withAuth(async (request, { supabase, user }) => {
  const { period, limit } = parseQuery(request, leaderboardQuerySchema);
  const payload = await appCache.getOrSet(`leaderboard:${user.id}:${period}:${limit}`, 45_000, async () => {
    await enforceRateLimit("search", `leaderboard:${user.id}`);
    const since = period === "this_month"
      ? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()
      : null;
    const result = await supabase.rpc("get_leaderboard", { p_since: since, p_limit: limit });
    const rows = (assertSupabase(result) ?? []) as Array<{
      position: number;
      user_id: string;
      full_name: string | null;
      avatar_url: string | null;
      score: number;
    }>;
    const index = await getDirectorySlugIndex(supabase, user.id);
    return {
      items: rows.map((row) => ({
        ...row,
        username: index.idToUsername.get(row.user_id) || toBaseUsername(row.full_name) || row.user_id,
      })),
    };
  });
  return Response.json(payload);
}, { querySchema: leaderboardQuerySchema });
