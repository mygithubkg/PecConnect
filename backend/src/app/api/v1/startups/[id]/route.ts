import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { startupUpdateSchema } from "@/schemas/phase-two";

const startupFields = "id,founder_id,founder_name,founder_avatar,name,tagline,description,industry,stage,location,website,looking_for,is_listed,created_at,updated_at";

function getId(request: Request) {
  const id = new URL(request.url).pathname.split("/").at(-1);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Startup ID is invalid");
  return id;
}

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `startup:${user.id}`);
  const result = await supabase.from("startup_directory").select(startupFields).eq("id", getId(request)).maybeSingle();
  if (result.error) throw new ApiError(500, "STARTUP_LOOKUP_FAILED", "Unable to load the startup");
  if (!result.data) throw new ApiError(404, "STARTUP_NOT_FOUND", "Startup not found");
  return Response.json(result.data);
});

export const PATCH = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `startup:${user.id}`);
  const input = await parseJson(request, startupUpdateSchema);
  const id = getId(request);
  const existing = await supabase.from("startup_directory").select("id,founder_id").eq("id", id).maybeSingle();
  if (existing.error) throw new ApiError(500, "STARTUP_LOOKUP_FAILED", "Unable to load the startup");
  if (!existing.data || existing.data.founder_id !== user.id) throw new ApiError(404, "STARTUP_NOT_FOUND", "Startup not found");
  const result = await supabase.from("startups").update(input).eq("id", id);
  if (result.error) throw new ApiError(500, "STARTUP_UPDATE_FAILED", "Unable to update the startup");
  const updated = await supabase.from("startup_directory").select(startupFields).eq("id", id).maybeSingle();
  if (updated.error) throw new ApiError(500, "STARTUP_LOOKUP_FAILED", "Unable to load the updated startup");
  if (!updated.data) throw new ApiError(404, "STARTUP_NOT_FOUND", "Startup not found");
  return Response.json(updated.data);
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `startup:${user.id}`);
  const id = getId(request);
  const existing = await supabase.from("startup_directory").select("id,founder_id").eq("id", id).maybeSingle();
  if (existing.error) throw new ApiError(500, "STARTUP_LOOKUP_FAILED", "Unable to load the startup");
  if (!existing.data || existing.data.founder_id !== user.id) throw new ApiError(404, "STARTUP_NOT_FOUND", "Startup not found");
  const result = await supabase.from("startups").delete().eq("id", id);
  if (result.error) throw new ApiError(500, "STARTUP_DELETE_FAILED", "Unable to remove the startup listing");
  return new Response(null, { status: 204 });
});
