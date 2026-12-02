import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

/**
 * بناء الواجهة فقط؛ الخادم يعمل على Cloudflare Workers (server/worker.ts).
 * أثناء التطوير: شغّل `pnpm dev` (Wrangler) وهو يخدم الواجهة المبنية والـ API معاً،
 * أو `pnpm dev:ui` لواجهة Vite مع تمرير /api و/media إلى Wrangler على المنفذ 8787.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/media": "http://127.0.0.1:8787",
      "/sitemap.xml": "http://127.0.0.1:8787",
      "/robots.txt": "http://127.0.0.1:8787",
    },
    fs: { strict: true, deny: ["**/.*"] },
  },
});
