import { z } from "zod";

export const onboardingCompleteSchema = z.object({}).strict();
export const introductionSchema = z.object({
  introduction: z.string().trim().max(2000),
}).strict();
