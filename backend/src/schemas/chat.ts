import { z } from "zod";

const allowedAttachmentMimes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const chatMessageCreateSchema = z.object({
  body: z.string().trim().max(4000).default(""),
  reply_to_id: z.string().uuid().optional(),
  attachment_path: z.string().trim().min(1).max(500).optional(),
  attachment_name: z.string().trim().min(1).max(255).optional(),
  attachment_mime: z.enum(allowedAttachmentMimes).optional(),
  attachment_size: z.number().int().min(1).max(10 * 1024 * 1024).optional(),
}).strict().superRefine((value, ctx) => {
  const attachmentFields = [
    value.attachment_path,
    value.attachment_name,
    value.attachment_mime,
    value.attachment_size,
  ];
  const definedCount = attachmentFields.filter((field) => field !== undefined).length;
  if (definedCount > 0 && definedCount < 4) {
    ctx.addIssue({
      code: "custom",
      message: "Attachment path, name, MIME type, and size must all be provided together",
    });
  }
  if (value.body.length === 0 && definedCount === 0) {
    ctx.addIssue({
      code: "custom",
      message: "Message text or an attachment is required",
    });
  }
});

export const chatMessageUpdateSchema = z.object({
  body: z.string().trim().min(1, "Message text cannot be empty").max(4000),
}).strict();

export const chatMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(40),
  cursor: z.string().datetime().optional(),
}).strict();

export const dmCreateSchema = z.object({
  recipient_id: z.string().uuid(),
}).strict();

export const blockCreateSchema = z.object({
  user_id: z.string().uuid(),
}).strict();

export const chatAttachmentUploadSchema = z.object({
  scope: z.enum(["community", "dm"]),
  target_id: z.string().uuid(),
  file: z.any(),
}).strict();

export const chatAttachmentUrlQuerySchema = z.object({
  scope: z.enum(["community", "dm"]),
  message_id: z.string().uuid(),
}).strict();
