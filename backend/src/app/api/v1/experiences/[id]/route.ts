import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson } from "@/lib/schemas";
import { experienceUpdateSchema } from "@/schemas/phase-two";

const feedFields = "id,author_id,author_name,author_avatar,category,company,role_title,title,body,tags,is_anonymous,helpful_count,created_at,updated_at";

function getId(request: Request) {
  const id = new URL(request.url).pathname.split("/").at(-1);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "VALIDATION_ERROR", "Experience ID is invalid");
  return id;
}

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `experience:${user.id}`);
  const id = getId(request);
  const result = await supabase.from("experience_feed").select(feedFields).eq("id", id).maybeSingle();
  if (result.error) throw new ApiError(500, "EXPERIENCE_LOOKUP_FAILED", "Unable to load the experience");
  if (!result.data) throw new ApiError(404, "EXPERIENCE_NOT_FOUND", "Experience not found");
  const mark = await supabase.from("experience_helpful_marks").select("id").eq("user_id", user.id).eq("experience_id", id).maybeSingle();
  if (mark.error) throw new ApiError(500, "HELPFUL_MARK_LOOKUP_FAILED", "Unable to load experience feedback state");
  return Response.json({ ...result.data, my_helpful: Boolean(mark.data) });
});

export const PATCH = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `experience:${user.id}`);
  const id = getId(request);
  const input = await parseJson(request, experienceUpdateSchema);
  const existing = await supabase.from("experience_feed").select("id,author_id").eq("id", id).maybeSingle();
  if (existing.error) throw new ApiError(500, "EXPERIENCE_LOOKUP_FAILED", "Unable to load the experience");
  if (!existing.data || existing.data.author_id !== user.id) throw new ApiError(404, "EXPERIENCE_NOT_FOUND", "Experience not found");
  const result = await supabase.from("experiences").update(input).eq("id", id);
  if (result.error) throw new ApiError(500, "EXPERIENCE_UPDATE_FAILED", "Unable to update the experience");
  const updated = await supabase.from("experience_feed").select(feedFields).eq("id", id).maybeSingle();
  if (updated.error) throw new ApiError(500, "EXPERIENCE_LOOKUP_FAILED", "Unable to load the updated experience");
  if (!updated.data) throw new ApiError(404, "EXPERIENCE_NOT_FOUND", "Experience not found");
  return Response.json({ ...updated.data, my_helpful: false });
});

export const DELETE = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `experience:${user.id}`);
  const id = getId(request);
  const existing = await supabase.from("experience_feed").select("id,author_id").eq("id", id).maybeSingle();
  if (existing.error) throw new ApiError(500, "EXPERIENCE_LOOKUP_FAILED", "Unable to load the experience");
  if (!existing.data || existing.data.author_id !== user.id) throw new ApiError(404, "EXPERIENCE_NOT_FOUND", "Experience not found");
  const result = await supabase.from("experiences").delete().eq("id", id);
  if (result.error) throw new ApiError(500, "EXPERIENCE_DELETE_FAILED", "Unable to delete the experience");
  return new Response(null, { status: 204 });
});
