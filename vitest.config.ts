import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./server/test/setup-env.ts"],
    include: ["server/**/*.test.ts", "shared/**/*.test.ts", "client/src/**/*.test.ts", "client/src/**/*.test.tsx"],
    // اختبارات القاعدة تعمل على SQLite حقيقية في الذاكرة لكل ملف اختبار.
    isolate: true,
  },
});
