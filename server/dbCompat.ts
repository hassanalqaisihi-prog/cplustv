/**
 * مساعدات توافق قاعدة البيانات بعد الانتقال من MySQL إلى Cloudflare D1 (SQLite).
 */

/** معرّف الصف المُدرج من نتيجة insert في D1 (بديل insertId في MySQL). */
export function insertedId(result: unknown): number {
  const meta = (result as { meta?: { last_row_id?: number } } | null | undefined)?.meta;
  return Number(meta?.last_row_id ?? 0) || 0;
}

/** D1 يقبل 100 معامل كحد أقصى في الاستعلام الواحد؛ نقطّع القوائم الطويلة. */
export const D1_MAX_PARAMS = 90;

export function chunk<T>(items: T[], size = D1_MAX_PARAMS): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** ينفّذ استعلاماً على أجزاء قائمة طويلة ويجمع النتائج. */
export async function inChunks<T, R>(items: T[], run: (part: T[]) => Promise<R[]>): Promise<R[]> {
  if (items.length === 0) return [];
  const parts = await Promise.all(chunk(items).map(run));
  return parts.flat();
}
