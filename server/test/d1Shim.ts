/**
 * بديل محلي لقاعدة Cloudflare D1 فوق node:sqlite (مدمج في Node 22) لتشغيل اختبارات الخادم
 * على SQLite حقيقية دون إنترنت ودون حساب Cloudflare.
 * يطبّق الجزء من واجهة D1 الذي يستخدمه Drizzle: prepare/bind/all/run/raw/first و batch.
 */
import { createRequire } from "node:module";
// يُحمَّل عبر require لأن Vite لا يتعرّف على node:sqlite كوحدة مدمجة.
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
type DatabaseSync = InstanceType<typeof DatabaseSync>;
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

type Param = string | number | bigint | null | Uint8Array;

function normalize(value: unknown): Param {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return Math.floor(value.getTime() / 1000);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (typeof value === "object" && !(value instanceof Uint8Array)) return JSON.stringify(value);
  return value as Param;
}

class Statement {
  private params: Param[] = [];
  constructor(private db: DatabaseSync, private sql: string) {}
  bind(...values: unknown[]) {
    const next = new Statement(this.db, this.sql);
    next.params = values.map(normalize);
    return next;
  }
  private stmt() {
    return this.db.prepare(this.sql);
  }
  async all<T = Record<string, unknown>>() {
    const results = this.stmt().all(...this.params) as T[];
    return { results, success: true, meta: { changes: 0, last_row_id: 0, duration: 0 } };
  }
  async first<T = Record<string, unknown>>(column?: string) {
    const row = this.stmt().get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (column ? row[column] : row) as T;
  }
  async run() {
    const info = this.stmt().run(...this.params);
    return { results: [], success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid), duration: 0 } };
  }
  async raw<T = unknown[]>() {
    const stmt = this.stmt();
    (stmt as unknown as { setReturnArrays?: (v: boolean) => void }).setReturnArrays?.(true);
    const rows = stmt.all(...this.params) as unknown[];
    return rows.map(row => (Array.isArray(row) ? row : Object.values(row as object))) as T[];
  }
}

export function createD1Shim(migrationsDir = join(process.cwd(), "migrations")) {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(migrationsDir).filter(f => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }
  return {
    prepare: (sql: string) => new Statement(db, sql),
    async batch(statements: { run(): Promise<unknown> }[]) {
      const out = [];
      for (const statement of statements) out.push(await statement.run());
      return out;
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
}

/** تخزين KV في الذاكرة للاختبارات. */
export function createMemoryKV() {
  const store = new Map<string, { value: ArrayBuffer; metadata: unknown }>();
  return {
    async put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { metadata?: Record<string, unknown> }) {
      const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value instanceof Uint8Array ? value : new Uint8Array(value);
      store.set(key, { value: bytes.slice().buffer, metadata: options?.metadata ?? null });
    },
    async getWithMetadata<M>(key: string) {
      const entry = store.get(key);
      return { value: entry?.value ?? null, metadata: (entry?.metadata ?? null) as M | null };
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}
