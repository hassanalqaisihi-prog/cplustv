/**
 * بديل مجاني لمهام Manus المجدولة.
 * لم نعد ننشئ مهمة خارجية لكل قصة/جدولة؛ بل يعمل Cron Trigger واحد من Cloudflare كل 5 دقائق
 * ويفحص قاعدة البيانات لينشر كل ما حان موعده (انظر server/cron.ts).
 * هذه الدوال تبقي التواقيع القديمة حتى لا يتغير كود لمّة، وتعيد معرّفاً محلياً.
 */
export type HeartbeatJob = {
  name: string;
  cron: string;
  path: string;
  method?: "POST" | "PUT";
  payload?: unknown;
  description?: string;
};

export type HeartbeatJobUpdate = Partial<Omit<HeartbeatJob, "name">> & { enable?: boolean };

export async function createHeartbeatJob(_job: HeartbeatJob, _sessionToken?: string): Promise<{ taskUid: string }> {
  return { taskUid: `local-${crypto.randomUUID()}` };
}

export async function updateHeartbeatJob(_taskUid: string, _update: HeartbeatJobUpdate, _sessionToken?: string): Promise<{ success: true }> {
  return { success: true };
}

export async function deleteHeartbeatJob(_taskUid: string, _sessionToken?: string): Promise<{ success: true }> {
  return { success: true };
}
