import { z } from "zod";
import type { ZodType } from "zod";
import { ApiError } from "@/lib/errors";

export async function parseJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new z.ZodError([{ code: "custom", path: [], message: "Body must be valid JSON" }]);
  }
  return schema.parse(value);
}

function getQueryParams(request: Request): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of new URL(request.url).searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      throw new ApiError(400, "VALIDATION_ERROR", `Query parameter '${key}' must not be repeated`);
    }
    query[key] = value;
  }
  return query;
}

export function validateQuery(request: Request, schema?: ZodType): unknown {
  const query = getQueryParams(request);
  if (!schema && Object.keys(query).length > 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "This endpoint does not accept query parameters");
  }
  return schema ? schema.parse(query) : query;
}

export function parseQuery<T extends z.ZodType>(request: Request, schema: T): z.infer<T> {
  return schema.parse(getQueryParams(request));
}
