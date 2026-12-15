"use client";

import createClient, { type Middleware } from "openapi-fetch";
import { z } from "zod";
import type { paths } from "@/lib/api/generated";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:3000";

async function authenticatedFetch(request: Request): Promise<Response> {
  const supabase = createBrowserSupabaseClient();
  const originalRequest = request.clone();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;

  const send = (token?: string) => {
    const headers = new Headers(originalRequest.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    else headers.delete("Authorization");
    return fetch(new Request(originalRequest.clone(), {
      headers,
      cache: "no-store",
      credentials: "omit",
    }));
  };

  const response = await send(sessionData.session?.access_token);
  if (response.status !== 401 || !sessionData.session) return response;

  const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError || !refreshed.session) return response;
  return send(refreshed.session.access_token);
}

export function apiRequest(path: string, init: RequestInit): Promise<Response> {
  return authenticatedFetch(new Request(new URL(path, apiBaseUrl), init));
}

const client = createClient<paths>({
  baseUrl: apiBaseUrl,
  fetch: async (request) => {
    const response = await authenticatedFetch(request);
    const clientResponse = response.clone();
    responseCopies.set(clientResponse, response);
    return clientResponse;
  },
});

const responseCopies = new WeakMap<Response, Response>();

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string().optional(),
    message: z.string().optional(),
    details: z.unknown().optional(),
  }).passthrough(),
  requestId: z.string().optional(),
}).passthrough();

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function parseErrorPayload(payload: unknown, response: Response): ApiError {
  const parsed = errorEnvelopeSchema.safeParse(payload);
  const retryHeader = response.headers.get("Retry-After");
  const retryAfter = retryHeader ? Number(retryHeader) : undefined;
  if (parsed.success) {
    const error = parsed.data.error;
    return new ApiError(
      error.message ?? (response.status === 429 ? "Please slow down and try again." : "The request could not be completed."),
      response.status,
      error.code ?? "REQUEST_FAILED",
      error.details,
      Number.isFinite(retryAfter) ? retryAfter : undefined,
    );
  }
  return new ApiError(
    response.status === 429 ? "Please slow down and try again." : "The request could not be completed.",
    response.status,
    response.status === 429 ? "RATE_LIMITED" : "REQUEST_FAILED",
    undefined,
    Number.isFinite(retryAfter) ? retryAfter : undefined,
  );
}

export async function apiFetch<T>(
  request: () => Promise<{ response: Response }>,
  responseSchema: z.ZodType<T>,
): Promise<T> {
  const result = await request();
  const response = responseCopies.get(result.response) ?? result.response;

  if (!response.ok) {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    throw parseErrorPayload(payload, response);
  }

  if (response.status === 204) return responseSchema.parse(undefined);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("The server returned an unreadable response.", 502, "INVALID_API_RESPONSE");
  }

  const validated = responseSchema.safeParse(payload);
  if (!validated.success) {
    throw new ApiError("The server response did not match the expected format.", 502, "INVALID_API_RESPONSE", validated.error.flatten());
  }
  return validated.data;
}

export { client as apiClient };
export type ApiPaths = paths;
export type ApiMiddleware = Middleware;
