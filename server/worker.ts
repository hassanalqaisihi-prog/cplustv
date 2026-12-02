/**
 * نقطة دخول Cloudflare Worker لموقع CPlus TV.
 * - /api/trpc/*        : واجهة tRPC (القناة، الأخبار، لمّة، الإدارة)
 * - /media/*           : الصور والملفات المخزّنة في KV
 * - /api/oembed        : فحص توفر بث يوتيوب
 * - /api/share/news/*  : صورة مشاركة الخبر (تحويل إلى صورة الخبر)
 * - /robots.txt, /sitemap.xml : أرشفة محركات البحث
 * - غير ذلك            : ملفات الواجهة المبنية (Static Assets) مع توجيه SPA
 * والمهام المجدولة عبر scheduled() (Cron Triggers).
 */
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { desc, isNull, lte, or } from "drizzle-orm";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";
import { createResLike, toReqLike } from "./_core/httpShim";
import { setCfEnv, setExecutionContext, type CfEnv, type ExecutionContextLike } from "./_core/cfEnv";
import { storageGet } from "./storage";
import { getNewsById } from "./content";
import { getDb } from "./db";
import { news } from "../drizzle/schema";
import { runScheduledTasks } from "./cron";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

function withSecurityHeaders(response: Response): Response {
  const res = new Response(response.body, response);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(key)) res.headers.set(key, value);
  return res;
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
}

function siteOrigin(request: Request, env: CfEnv): string {
  return (env.PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/+$/, "");
}

async function handleMedia(pathname: string): Promise<Response> {
  const key = decodeURIComponent(pathname.slice("/media/".length));
  if (!key || key.includes("..")) return new Response("Bad request", { status: 400 });
  const file = await storageGet(key);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type": file.contentType,
      // أسماء الملفات تحمل لاحقة عشوائية فلا تتغير محتوياتها؛ يمكن تخزينها طويلاً.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

async function handleOembed(url: URL): Promise<Response> {
  const videoId = (url.searchParams.get("videoId") ?? "").trim();
  if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return json({ error: "Invalid videoId" }, 400);
  try {
    const target = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const response = await fetch(target, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return json({});
    const data = (await response.json()) as { title?: string };
    return json(data.title ? { title: data.title } : {}, 200, { "Cache-Control": "public, max-age=60" });
  } catch {
    return json({});
  }
}

async function handleShareImage(pathname: string, request: Request): Promise<Response> {
  const id = Number(pathname.match(/^\/api\/share\/news\/(\d+)\.png$/)?.[1]);
  const fallback = new URL("/og-cplus.webp", request.url).toString();
  if (!Number.isInteger(id) || id <= 0) return Response.redirect(fallback, 302);
  const item = await getNewsById(id).catch(() => null);
  const image = item?.imageUrl?.trim();
  if (!item || !image || (item.scheduledPublishAt && item.scheduledPublishAt > Date.now())) return Response.redirect(fallback, 302);
  return Response.redirect(new URL(image, request.url).toString(), 302);
}

function robots(origin: string): Response {
  const body = ["User-agent: *", "Allow: /", "Disallow: /admin", "Disallow: /profile", "Disallow: /api/", "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

const STATIC_PAGES = ["/", "/news", "/programs", "/today", "/reels", "/academy", "/about", "/lamma", "/lamma/explore", "/lamma/communities", "/help", "/privacy", "/terms"];

async function sitemap(origin: string): Promise<Response> {
  const urls = STATIC_PAGES.map(path => `<url><loc>${origin}${path}</loc></url>`);
  try {
    const db = await getDb();
    if (db) {
      const rows = await db
        .select({ id: news.id })
        .from(news)
        .where(or(isNull(news.scheduledPublishAt), lte(news.scheduledPublishAt, Date.now())))
        .orderBy(desc(news.id))
        .limit(1000);
      for (const row of rows) urls.push(`<url><loc>${origin}/news/${row.id}</loc></url>`);
    }
  } catch (error) {
    console.warn("[sitemap] news query failed", error);
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=1800" } });
}

async function handleTrpc(request: Request): Promise<Response> {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: request,
    router: appRouter,
    createContext: ({ req, resHeaders }) => createContext({ req: toReqLike(req), res: createResLike(resHeaders) }),
    onError({ error, path }) {
      if (error.code === "INTERNAL_SERVER_ERROR") console.error(`[tRPC] ${path ?? "?"}`, error);
    },
  });
}

export default {
  async fetch(request: Request, env: CfEnv, ctx: ExecutionContextLike): Promise<Response> {
    setCfEnv(env);
    setExecutionContext(ctx);
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      if (pathname.startsWith("/api/trpc")) return withSecurityHeaders(await handleTrpc(request));
      if (pathname.startsWith("/media/")) return withSecurityHeaders(await handleMedia(pathname));
      if (pathname === "/api/oembed") return await handleOembed(url);
      if (pathname.startsWith("/api/share/news/")) return await handleShareImage(pathname, request);
      if (pathname === "/api/health") return json({ ok: true, time: new Date().toISOString() });
      if (pathname === "/robots.txt") return robots(siteOrigin(request, env));
      if (pathname === "/sitemap.xml") return await sitemap(siteOrigin(request, env));
      if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
      return withSecurityHeaders(await env.ASSETS.fetch(request));
    } catch (error) {
      console.error("[worker] unhandled", error);
      return json({ error: "خطأ داخلي في الخادم" }, 500);
    }
  },

  async scheduled(_event: unknown, env: CfEnv, ctx: ExecutionContextLike): Promise<void> {
    setCfEnv(env);
    setExecutionContext(ctx);
    ctx.waitUntil(runScheduledTasks().then(results => console.log("[cron]", JSON.stringify(results))));
  },
};
