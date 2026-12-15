import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/errors";

type AuditEntry = {
  actorId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
};

export async function writeAuditLog(client: SupabaseClient, entry: AuditEntry): Promise<void> {
  const { error } = await client.from("audit_logs").insert({
    actor_id: entry.actorId,
    action: entry.action,
    entity: entry.entity,
    entity_id: entry.entityId ?? null,
    metadata: entry.metadata ?? {},
    ip: entry.ip ?? null,
  });
  if (error) throw new ApiError(500, "AUDIT_LOG_FAILED", "Unable to record the required audit event");
}
