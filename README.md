# CPlus TV — قناة سي بلس الفضائية

موقع القناة (بث مباشر، أخبار، برامج، ريلز، أكاديمية) وشبكتها الاجتماعية **لَمّة**.

- **الواجهة:** React 19 + Vite + Tailwind 4 (عربية RTL)
- **الخادم:** tRPC على Cloudflare Workers — `server/worker.ts`
- **قاعدة البيانات:** Cloudflare D1 (SQLite) عبر Drizzle — `drizzle/schema.ts`، الترحيلات في `migrations/`
- **الملفات:** Cloudflare KV تُخدَّم من `/media/*`
- **مجدولة:** Cron كل 5 دقائق — `server/cron.ts`

| الأمر | الوظيفة |
| --- | --- |
| `pnpm dev` | تشغيل محلي كامل (واجهة + خادم + قاعدة محلية) على http://localhost:8787 |
| `pnpm check` | فحص الأنواع |
| `pnpm test` | الاختبارات (SQLite في الذاكرة) |
| `pnpm deploy` | بناء ونشر على Cloudflare |
| `pnpm db:backup` | نسخة احتياطية من القاعدة إلى `backups/` |

قبل أول `pnpm dev` محلياً: `pnpm db:migrate:local`، وأنشئ ملف `.dev.vars` فيه:
```
JWT_SECRET=اكتب-هنا-نصاً-عشوائياً-طويلاً-32-حرفاً-على-الأقل
ADMIN_BOOTSTRAP_PASSWORD=كلمة-مرور-مؤقتة
```

النشر الكامل: [docs/DEPLOY_AR.md](docs/DEPLOY_AR.md) · خطة إعادة البناء: [docs/FREE_REBUILD_PLAN.md](docs/FREE_REBUILD_PLAN.md)
