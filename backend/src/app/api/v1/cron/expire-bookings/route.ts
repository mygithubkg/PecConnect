import { getEnv } from "@/lib/env";
import { ApiError, assertSupabase, errorResponse } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase";

export async function POST(request: Request) {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  try {
    if (new URL(request.url).searchParams.size > 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "This endpoint does not accept query parameters");
    }
    const secret = getEnv().CRON_SECRET;
    if (!secret) throw new ApiError(503, "CRON_NOT_CONFIGURED", "Scheduled jobs are not configured");
    if (request.headers.get("authorization") !== `Bearer ${secret}`) {
      throw new ApiError(401, "UNAUTHENTICATED", "Invalid cron authorization");
    }
    const count = assertSupabase(await createAdminClient().rpc("expire_bookings"));
    return Response.json({ expired: count }, { headers: { "X-Request-Id": requestId } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
