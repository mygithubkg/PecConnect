import { withRole } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { adminUserListQuerySchema } from "@/schemas/admin";

export const GET = withRole(["admin"], async (request) => {
  const filters = parseQuery(request, adminUserListQuerySchema);
  let query = createAdminClient().from("profiles")
    .select("id,full_name,member_type,alumni_category,branch,graduation_year,current_company,role,status,is_verified,verified_at,onboarding_completed,created_at,last_seen_at")
    .order("id")
    .limit(filters.limit + 1);
  if (filters.q) query = query.textSearch("search_vector", filters.q, { type: "websearch" });
  if (filters.role) query = query.eq("role", filters.role);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.member_type) query = query.eq("member_type", filters.member_type);
  if (filters.cursor) query = query.gt("id", filters.cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > filters.limit;
  const items = rows.slice(0, filters.limit);
  return Response.json({ items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null });
}, { querySchema: adminUserListQuerySchema });
