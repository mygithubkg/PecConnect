import { z } from "zod";

export const bookingCreateSchema = z.object({
  mentor_id: z.string().uuid(),
  slot_id: z.string().uuid(),
  topic: z.string().trim().min(1).max(160),
  message: z.string().trim().max(3000).default(""),
}).strict();

export const bookingTransitionSchema = z.object({
  status: z.enum(["accepted", "declined", "cancelled", "completed", "no_show"]),
  decline_reason: z.string().trim().max(1000).default(""),
  meeting_link: z.string().url().max(1000).optional(),
}).strict().refine((value) => value.status !== "declined" || value.decline_reason.length > 0, {
  path: ["decline_reason"],
  message: "A reason is required when declining a booking",
});
