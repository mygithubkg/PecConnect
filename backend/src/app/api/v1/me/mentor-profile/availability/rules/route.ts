import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { weeklyRuleSchema } from "@/schemas/mentor";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("weekly_availability_rules")
    .select("id,day_of_week,starts_at,ends_at,timezone,active,created_at")
    .eq("mentor_id", user.id)
    .order("day_of_week");
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  const input = await parseJson(request, weeklyRuleSchema);
  const result = await supabase.from("weekly_availability_rules")
    .insert({ ...input, mentor_id: user.id })
    .select("id,day_of_week,starts_at,ends_at,timezone,active,created_at")
    .single();
  const rule = assertSupabase(result);
  if (!rule) throw new ApiError(500, "AVAILABILITY_RULE_CREATE_FAILED", "Unable to create the availability rule");
  const generated = await createAdminClient().rpc("generate_weekly_availability", { p_mentor_id: user.id });
  if (generated.error) throw new ApiError(500, "AVAILABILITY_GENERATION_FAILED", "Unable to generate availability slots");
  return Response.json({ ...rule, generated_slots: generated.data }, { status: 201 });
});
