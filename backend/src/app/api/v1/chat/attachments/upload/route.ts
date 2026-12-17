import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase";

const maxBytes = 10 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["application/pdf", "pdf"],
  ["text/plain", "txt"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
]);

const scopeSchema = z.enum(["community", "dm"]);
const uuidSchema = z.string().uuid();

export const POST = withAuth(async (request, { supabase, user }) => {
  await enforceRateLimit("write", `chat-attachment-upload:${user.id}`);
  const form = await request.formData();
  const scopeParsed = scopeSchema.safeParse(form.get("scope"));
  const targetParsed = uuidSchema.safeParse(form.get("target_id"));
  const file = form.get("file");

  if (!scopeParsed.success || !targetParsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Valid scope and target_id are required");
  }
  if (!(file instanceof File)) {
    throw new ApiError(400, "ATTACHMENT_REQUIRED", "Choose an image or document to attach");
  }

  const extension = allowedTypes.get(file.type);
  if (!extension) {
    throw new ApiError(400, "ATTACHMENT_TYPE_INVALID", "Supported formats: JPG, PNG, WebP, GIF, PDF, TXT, or DOCX");
  }
  if (file.size < 1 || file.size > maxBytes) {
    throw new ApiError(400, "ATTACHMENT_SIZE_INVALID", "Attachments must be smaller than 10 MiB");
  }

  const scope = scopeParsed.data;
  const targetId = targetParsed.data;

  if (scope === "community") {
    const [communityRes, membershipRes] = await Promise.all([
      supabase.from("communities").select("id,is_archived").eq("id", targetId).maybeSingle(),
      supabase
        .from("community_members")
        .select("user_id")
        .eq("community_id", targetId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    const community = assertSupabase(communityRes);
    if (!community || community.is_archived) {
      throw new ApiError(404, "COMMUNITY_NOT_FOUND", "Community not found");
    }
    if (!assertSupabase(membershipRes)) {
      throw new ApiError(403, "COMMUNITY_MEMBERSHIP_REQUIRED", "Join this community before uploading attachments");
    }
  } else {
    const convRes = await supabase
      .from("dm_conversations")
      .select("id,user_one_id,user_two_id")
      .eq("id", targetId)
      .maybeSingle();
    const conv = assertSupabase(convRes);
    if (!conv || (conv.user_one_id !== user.id && conv.user_two_id !== user.id)) {
      throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");
    }
    const peerId = conv.user_one_id === user.id ? conv.user_two_id : conv.user_one_id;
    const blockRes = await supabase
      .from("user_blocks")
      .select("blocker_id")
      .or(
        `and(blocker_id.eq.${user.id},blocked_id.eq.${peerId}),and(blocker_id.eq.${peerId},blocked_id.eq.${user.id})`,
      );
    if ((assertSupabase(blockRes) ?? []).length > 0) {
      throw new ApiError(403, "USER_BLOCKED", "Attachments cannot be uploaded in a blocked conversation");
    }
  }

  const path = `${scope}/${targetId}/${user.id}/${crypto.randomUUID()}.${extension}`;
  const storage = createAdminClient().storage.from("chat-attachments");
  const uploaded = await storage.upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploaded.error) {
    throw new ApiError(500, "ATTACHMENT_UPLOAD_FAILED", "Unable to store attachment securely");
  }

  const signed = await storage.createSignedUrl(path, 15 * 60);
  const safeName = file.name.trim().slice(0, 255) || `attachment.${extension}`;

  return Response.json(
    {
      attachment_path: path,
      attachment_name: safeName,
      attachment_mime: file.type,
      attachment_size: file.size,
      preview_url: signed.error ? null : signed.data.signedUrl,
    },
    { status: 201 },
  );
});
