import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { InsertUser, users } from "../drizzle/schema";
import { getCfEnv } from "./_core/cfEnv";

type Db = ReturnType<typeof drizzle>;
let _db: Db | null = null;
let _boundTo: unknown = null;

/** يعيد اتصال Drizzle بقاعدة Cloudflare D1 الخاصة بالطلب الحالي. */
export async function getDb(): Promise<Db | null> {
  const env = getCfEnv();
  if (!env?.DB) return null;
  if (!_db || _boundTo !== env.DB) {
    // نوع D1 من مكتبة Drizzle يطابق ربط Cloudflare الفعلي؛ نحوّل النوع المصغّر إليه.
    _db = drizzle(env.DB as unknown as Parameters<typeof drizzle>[0]);
    _boundTo = env.DB;
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  const values: InsertUser = { openId: user.openId, lastSignedIn: user.lastSignedIn ?? new Date() };
  const updateSet: Partial<InsertUser> = { lastSignedIn: values.lastSignedIn };
  for (const field of ["name", "email", "loginMethod"] as const) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  }
  await db.insert(users).values(values).onConflictDoUpdate({ target: users.openId, set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}
