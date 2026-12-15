import { randomUUID } from "node:crypto";
import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { startupCreateSchema, startupListQuerySchema } from "@/schemas/phase-two";

const startupFields = "id,founder_id,founder_name,founder_avatar,name,tagline,description,industry,stage,location,website,looking_for,is_listed,created_at,updated_at";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `startups:${user.id}`);
  const filters = parseQuery(request, startupListQuerySchema);
  let query = supabase.from("startup_directory").select(startupFields).eq("is_listed", true)
    .order("created_at", { ascending: false }).limit(filters.limit + 1);
  if (filters.q) query = query.ilike("name", `%${filters.q}%`);
  if (filters.industry) query = query.ilike("industry", `%${filters.industry}%`);
  if (filters.stage) query = query.eq("stage", filters.stage);
  if (filters.cursor) query = query.lt("created_at", filters.cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > filters.limit;
  const items = rows.slice(0, filters.limit);
  return Response.json({ items, nextCursor: hasMore ? String(rows[filters.limit - 1]?.created_at ?? "") : null });
}, { querySchema: startupListQuerySchema });

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `startups:${user.id}`);
  const input = await parseJson(request, startupCreateSchema);
  const id = randomUUID();
  const result = await supabase.from("startups").insert({ ...input, id, founder_id: user.id });
  if (result.error?.code === "23514") throw new ApiError(400, "STARTUP_INVALID", "Startup listing is not valid");
  assertSupabase(result);
  const startup = await supabase.from("startup_directory").select(startupFields).eq("id", id).single();
  if (startup.error) throw new ApiError(500, "STARTUP_LOOKUP_FAILED", "Startup was created but could not be loaded");
  return Response.json(startup.data, { status: 201 });
});
