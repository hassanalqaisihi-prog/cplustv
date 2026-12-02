/**
 * روابط بيئة Cloudflare Workers (قاعدة D1، تخزين KV، Workers AI، الأسرار).
 * تُضبط مرة في بداية كل طلب أو مهمة مجدولة عبر setCfEnv().
 */
// أنواع مصغّرة لروابط Cloudflare حتى لا نخلط أنواع Workers العامة بأنواع المتصفح في نفس المشروع.
export interface D1Like {
  prepare(query: string): unknown;
  batch(statements: unknown[]): Promise<unknown[]>;
  exec(query: string): Promise<unknown>;
}
export interface KVLike {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { metadata?: Record<string, unknown>; expirationTtl?: number }): Promise<void>;
  getWithMetadata<M>(key: string, type: "arrayBuffer"): Promise<{ value: ArrayBuffer | null; metadata: M | null }>;
  delete(key: string): Promise<void>;
}
export interface AiLike {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}
export interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}
export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface CfEnv {
  /** قاعدة البيانات (Cloudflare D1). */
  DB: D1Like;
  /** تخزين الصور والملفات (Cloudflare KV). */
  MEDIA: KVLike;
  /** الذكاء الاصطناعي (Cloudflare Workers AI) — اختياري. */
  AI?: AiLike;
  AI_MODEL?: string;
  /** ملفات الواجهة المبنية (Workers Static Assets). */
  ASSETS: FetcherLike;
  JWT_SECRET?: string;
  ADMIN_BOOTSTRAP_PASSWORD?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  PUBLIC_SITE_URL?: string;
  PASSWORD_ITERATIONS?: string;
  TELEGRAM_CHANNEL_ID?: string;
  VAPID_SUBJECT?: string;
  NODE_ENV?: string;
}

let current: CfEnv | null = null;
let currentCtx: ExecutionContextLike | null = null;

/** يربط سياق التنفيذ حتى تكتمل المهام الخلفية بعد إرسال الرد (ctx.waitUntil). */
export function setExecutionContext(ctx: ExecutionContextLike | null) {
  currentCtx = ctx;
}

/**
 * يُبقي وعداً حياً بعد إرسال الرد. في Workers تُلغى العمليات غير المنتظرة عند انتهاء الطلب
 * ما لم تُسجَّل بـ waitUntil، لذلك تمر عبرها كل المهام "أطلق وانسَ" (السجلات، الإشعارات).
 */
export function keepAlive<T>(promise: Promise<T>): Promise<T> {
  currentCtx?.waitUntil(promise.catch(() => undefined));
  return promise;
}

export function setCfEnv(env: CfEnv) {
  current = env;
  // نجعل الأسرار متاحة لبقية الكود الذي يقرأ process.env.
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  if (proc) {
    proc.env ??= {};
    for (const [key, value] of Object.entries(env)) {
      if (typeof value === "string") proc.env[key] = value;
    }
  }
}

export function getCfEnv(): CfEnv | null {
  return current;
}

export function requireCfEnv(): CfEnv {
  if (!current) throw new Error("Cloudflare environment is not initialised");
  return current;
}
