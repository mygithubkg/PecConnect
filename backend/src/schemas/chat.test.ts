import { describe, expect, it } from "vitest";
import {
  blockCreateSchema,
  chatAttachmentUrlQuerySchema,
  chatMessageCreateSchema,
  chatMessageUpdateSchema,
  dmCreateSchema,
} from "@/schemas/chat";
import { communitiesListQuerySchema, communityMembersQuerySchema } from "@/schemas/community";
import { moderationActionSchema, reportCreateSchema } from "@/schemas/moderation";
import { normalizeConversationPair } from "@/services/chat";

const sampleUuid = "11111111-1111-4111-8111-111111111111";
const secondUuid = "22222222-2222-4222-8222-222222222222";

describe("communities and chat schemas", () => {
  it("requires either message body or complete attachment metadata", () => {
    expect(chatMessageCreateSchema.safeParse({ body: "" }).success).toBe(false);
    expect(
      chatMessageCreateSchema.safeParse({
        body: "",
        attachment_path: `community/${sampleUuid}/${secondUuid}/file.png`,
      }).success,
    ).toBe(false);

    expect(chatMessageCreateSchema.safeParse({ body: "Hello PEC!" }).success).toBe(true);
    expect(
      chatMessageCreateSchema.safeParse({
        body: "",
        attachment_path: `community/${sampleUuid}/${secondUuid}/file.png`,
        attachment_name: "notes.png",
        attachment_mime: "image/png",
        attachment_size: 2048,
      }).success,
    ).toBe(true);
  });

  it("validates chat edits, DM creation, blocks, and member search queries", () => {
    expect(chatMessageUpdateSchema.safeParse({ body: "   " }).success).toBe(false);
    expect(chatMessageUpdateSchema.safeParse({ body: "Updated text" }).success).toBe(true);
    expect(dmCreateSchema.safeParse({ recipient_id: sampleUuid }).success).toBe(true);
    expect(blockCreateSchema.safeParse({ user_id: secondUuid }).success).toBe(true);
    expect(communitiesListQuerySchema.parse({ include_archived: "true" })).toEqual({ include_archived: true });
    expect(communityMembersQuerySchema.parse({ q: "cse", limit: "25" })).toEqual({ q: "cse", limit: 25 });
    expect(chatAttachmentUrlQuerySchema.parse({ scope: "dm", message_id: sampleUuid })).toEqual({
      scope: "dm",
      message_id: sampleUuid,
    });
  });

  it("supports reporting and moderating community and direct messages", () => {
    expect(
      reportCreateSchema.safeParse({
        target_type: "community_message",
        target_id: sampleUuid,
        reason: "spam",
        details: "Repeated spam links",
      }).success,
    ).toBe(true);

    expect(
      moderationActionSchema.safeParse({
        target_type: "dm_message",
        target_id: secondUuid,
        action: "hide",
        reason: "Abusive direct message",
      }).success,
    ).toBe(true);
  });

  it("normalizes 1-on-1 DM user pairs deterministically regardless of initiator", () => {
    expect(normalizeConversationPair(secondUuid, sampleUuid)).toEqual({
      userOneId: sampleUuid,
      userTwoId: secondUuid,
    });
    expect(normalizeConversationPair(sampleUuid, secondUuid)).toEqual({
      userOneId: sampleUuid,
      userTwoId: secondUuid,
    });
  });
});
