// يجهّز بيئة Cloudflare وهمية للاختبارات: SQLite حقيقية في الذاكرة + KV في الذاكرة.
import { setCfEnv } from "../_core/cfEnv";
import { createD1Shim, createMemoryKV } from "./d1Shim";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-test-secret-test-secret-123";
process.env.CPLUS_RATE_LIMIT_BYPASS = "1";
process.env.NODE_ENV = "test";

setCfEnv({
  DB: createD1Shim(),
  MEDIA: createMemoryKV(),
  ASSETS: { fetch: async () => new Response("asset", { status: 200 }) },
});
