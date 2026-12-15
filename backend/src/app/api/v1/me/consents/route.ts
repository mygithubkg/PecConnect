import { getEnv } from "@/lib/env";
import { withAuth } from "@/lib/auth";
import { assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { consentSchema } from "@/schemas/profile";

export const GET = withAuth(async (_request, { supabase, user }) => {
  const result = await supabase.from("consents").select("document_type,version,accepted_at").eq("user_id", user.id);
  return Response.json({ items: assertSupabase(result) });
});

export const POST = withAuth(async (request, { supabase, user }) => {
  const input = await parseJson(request, consentSchema);
  const env = getEnv();
  const expectedVersion = input.document_type === "terms" ? env.TERMS_VERSION : env.PRIVACY_VERSION;
  if (input.version !== expectedVersion) {
    return Response.json({ error: { code: "VERSION_MISMATCH", message: "Accept the current document version" } }, { status: 409 });
  }
  const result = await supabase.from("consents").upsert(
    { user_id: user.id, document_type: input.document_type, version: input.version },
    { onConflict: "user_id,document_type,version", ignoreDuplicates: true },
  ).select("document_type,version,accepted_at");
  return Response.json({ items: assertSupabase(result) }, { status: 201 });
});
