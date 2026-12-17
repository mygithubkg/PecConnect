import { withAuth } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { parseUuidSegment } from "@/services/chat";

export const POST = withAuth(async (request, { supabase, user }) => {
  const conversationId = parseUuidSegment(request, -2, "Conversation ID");
  const result = await supabase.rpc("mark_dm_conversation_read", {
    p_conversation_id: conversationId,
  });
  if (result.error) {
    if (result.error.message.includes("Conversation not found")) {
      throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");
    }
    throw new ApiError(500, "DM_READ_FAILED", "Unable to mark conversation as read");
  }

  const row = result.data as {
    id: string;
    user_one_id: string;
    user_one_last_read_at: string;
    user_two_last_read_at: string;
  };
  const lastReadAt = row.user_one_id === user.id ? row.user_one_last_read_at : row.user_two_last_read_at;

  return Response.json({
    conversation_id: row.id,
    last_read_at: lastReadAt,
  });
});
