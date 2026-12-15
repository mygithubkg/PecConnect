import { randomUUID } from "node:crypto";
import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { parseJson, parseQuery } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase";
import { resumeReviewCreateSchema, resumeReviewListQuerySchema } from "@/schemas/phase-two";

const requestFields = "id,requester_id,reviewer_id,requester_name,reviewer_name,request_message,status,feedback,created_at,updated_at,completed_at";

export const GET = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("search", `resume-reviews:${user.id}`);
  const filters = parseQuery(request, resumeReviewListQuerySchema);
  let query = supabase.from("resume_review_directory").select(requestFields)
    .order("created_at", { ascending: false }).limit(filters.limit + 1);
  if (filters.view === "open") query = query.eq("status", "requested").is("requester_id", null);
  else query = query.or(`requester_id.eq.${user.id},reviewer_id.eq.${user.id}`);
  if (filters.cursor) query = query.lt("created_at", filters.cursor);
  const rows = assertSupabase(await query) ?? [];
  const hasMore = rows.length > filters.limit;
  const items = rows.slice(0, filters.limit);
  return Response.json({
    items,
    nextCursor: hasMore ? items[items.length - 1]?.created_at ?? null : null,
  });
}, { querySchema: resumeReviewListQuerySchema });

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `resume-review:${user.id}`);
  const input = await parseJson(request, resumeReviewCreateSchema);
  if (!input.resume_path.startsWith(`${user.id}/`)) {
    throw new ApiError(400, "INVALID_RESUME_PATH", "Upload your resume before requesting a review");
  }
  const admin = createAdminClient();
  const existingFile = await admin.storage.from("resume-reviews").createSignedUrl(input.resume_path, 60);
  if (existingFile.error) throw new ApiError(400, "RESUME_NOT_FOUND", "The uploaded resume could not be found");
  const id = randomUUID();
  const result = await supabase.from("resume_review_requests")
    .insert({ id, requester_id: user.id, resume_path: input.resume_path, request_message: input.request_message });
  if (result.error) throw new ApiError(500, "RESUME_REVIEW_CREATE_FAILED", "Unable to create the resume-review request");
  const created = await supabase.from("resume_review_directory").select(requestFields).eq("id", id).single();
  if (created.error) throw new ApiError(500, "RESUME_REVIEW_LOOKUP_FAILED", "Request was submitted but could not be loaded");
  return Response.json(created.data, { status: 201 });
});
