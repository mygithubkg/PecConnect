import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseQuery } from "@/lib/schemas";
import { leaderboardQuerySchema } from "@/schemas/phase-two";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `leaderboard:${user.id}`);
  const { period, limit } = parseQuery(request, leaderboardQuerySchema);
  const since = period === "this_month"
    ? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()
    : null;
  const result = await supabase.rpc("get_leaderboard", { p_since: since, p_limit: limit });
  return Response.json({ items: assertSupabase(result) ?? [] });
}, { querySchema: leaderboardQuerySchema });
