import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isMissingDatabaseObjectError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42883" || error.code === "42P01";
}

export function errorResponse(error: unknown, requestId: string): Response {
  if (error instanceof ZodError) {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: "Request validation failed", details: error.flatten() }, requestId },
      { status: 400, headers: { "X-Request-Id": requestId } },
    );
  }
  if (error instanceof ApiError) {
    const headers = new Headers({ "X-Request-Id": requestId });
    if (error.status === 429 && typeof error.details === "object" && error.details !== null && "retryAfter" in error.details) {
      headers.set("Retry-After", String(error.details.retryAfter));
    }
    return Response.json(
      { error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) }, requestId },
      { status: error.status, headers },
    );
  }
  console.error(JSON.stringify({ event: "request_error", requestId, error: "unhandled" }));
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" }, requestId },
    { status: 500, headers: { "X-Request-Id": requestId } },
  );
}

export function assertSupabase<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error) {
    console.error(
      JSON.stringify({
        event: "supabase_error",
        code: result.error.code ?? null,
        message: result.error.message,
      }),
    );
    if (isMissingDatabaseObjectError(result.error)) {
      throw new ApiError(
        503,
        "MIGRATION_REQUIRED",
        "Database schema is missing required updates. Apply pending Supabase migrations and retry.",
      );
    }
    throw new ApiError(500, "DATABASE_ERROR", "The request could not be completed");
  }
  return result.data;
}
