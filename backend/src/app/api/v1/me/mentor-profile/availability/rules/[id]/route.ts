import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase";
import { parseJson } from "@/lib/schemas";
import { weeklyRuleSchema } from "@/schemas/mentor";
import { z } from "zod";

export const PATCH = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const input = await parseJson(request, weeklyRuleSchema);
  const result = await supabase.from("weekly_availability_rules")
    .update(input)
    .eq("id", id)
    .eq("mentor_id", user.id)
    .select("id,day_of_week,starts_at,ends_at,timezone,active,created_at")
    .maybeSingle();
  const rule = assertSupabase(result);
  if (!rule) throw new ApiError(404, "AVAILABILITY_RULE_NOT_FOUND", "Availability rule not found");
  const generated = await createAdminClient().rpc("generate_weekly_availability", { p_mentor_id: user.id });
  if (generated.error) throw new ApiError(500, "AVAILABILITY_GENERATION_FAILED", "Unable to generate availability slots");
  return Response.json({ ...rule, generated_slots: generated.data });
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  const id = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-1));
  const result = await supabase.from("weekly_availability_rules")
    .delete()
    .eq("id", id)
    .eq("mentor_id", user.id)
    .select("id");
  const deleted = assertSupabase(result);
  if (!deleted?.length) throw new ApiError(404, "AVAILABILITY_RULE_NOT_FOUND", "Availability rule not found");
  return new Response(null, { status: 204 });
});
