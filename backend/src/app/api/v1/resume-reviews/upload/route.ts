import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase";

const maxBytes = 10 * 1024 * 1024;
const allowedTypes = new Map([
  ["application/pdf", "pdf"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
]);

export const POST = withAuth(async (request, { user }) => {
  await enforceRateLimit("write", `resume-upload:${user.id}`);
  const form = await request.formData();
  const file = form.get("resume");
  if (!(file instanceof File)) throw new ApiError(400, "RESUME_REQUIRED", "Choose a PDF or DOCX resume");
  const extension = allowedTypes.get(file.type);
  if (!extension) throw new ApiError(400, "RESUME_TYPE_INVALID", "Resume must be a PDF or DOCX file");
  if (file.size < 1 || file.size > maxBytes) throw new ApiError(400, "RESUME_SIZE_INVALID", "Resume must be smaller than 10 MiB");

  const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
  const uploaded = await createAdminClient().storage.from("resume-reviews").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploaded.error) throw new ApiError(500, "RESUME_UPLOAD_FAILED", "Unable to store the resume securely");
  return Response.json({ resume_path: path, file_name: file.name, size: file.size }, { status: 201 });
});
