# نشر موقع CPlus TV مجاناً — خطوة بخطوة

كل ما يلي مجاني ولا يحتاج بطاقة دفع. يتطلب حاسوباً عليه **Node.js 22** واتصالاً بالإنترنت.

## 1) أول مرة على حاسوبك

```bash
cd D:\CPlusTV
npm install -g pnpm
pnpm install
pnpm check      # فحص الأنواع
pnpm test       # الاختبارات (تعمل على SQLite محلية، لا تحتاج حساب Cloudflare)
pnpm build      # بناء الواجهة
```

## 2) حساب Cloudflare (مجاني)

1. أنشئ حساباً على cloudflare.com بالبريد الإلكتروني.
2. سجّل الدخول من الطرفية مرة واحدة:
   ```bash
   npx wrangler login
   ```
3. أنشئ قاعدة البيانات ومساحة الملفات:
   ```bash
   npx wrangler d1 create cplustv
   npx wrangler kv namespace create MEDIA
   ```
   انسخ `database_id` و `id` الظاهرين وضعهما في `wrangler.toml` مكان `REPLACE_WITH_D1_DATABASE_ID` و `REPLACE_WITH_KV_NAMESPACE_ID`.
4. أنشئ جداول القاعدة:
   ```bash
   pnpm db:migrate:remote
   ```
5. الأسرار:
   ```bash
   npx wrangler secret put JWT_SECRET                # نص عشوائي طويل (32 حرفاً فأكثر)
   npx wrangler secret put ADMIN_BOOTSTRAP_PASSWORD  # كلمة مرور أول دخول للوحة الإدارة (8 أحرف فأكثر)
   ```
   اختيارية: `PUBLIC_SITE_URL`، و `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (إشعارات المالك) + `TELEGRAM_CHANNEL_ID` (نشر الأخبار العاجلة في القناة).
6. النشر:
   ```bash
   pnpm deploy
   ```
   سيظهر رابط مثل `https://cplustv.<اسمك>.workers.dev`.

## 3) أول دخول للوحة الإدارة

افتح `/admin` — اسم المستخدم `cplus` وكلمة المرور هي `ADMIN_BOOTSTRAP_PASSWORD`. **غيّر كلمة المرور فوراً** من إعدادات اللوحة؛ بعد ذلك لا تعود كلمة المرور الأولية تعمل.

## 4) الربط بـ GitHub (نشر تلقائي)

1. ارفع المشروع إلى مستودع على GitHub (الفرع `main`).
2. في Cloudflare: My Profile ← API Tokens ← Create Token ← قالب **Edit Cloudflare Workers**. انسخ التوكن.
3. في GitHub: Settings ← Secrets and variables ← Actions، أضف:
   - `CLOUDFLARE_API_TOKEN` = التوكن
   - `CLOUDFLARE_ACCOUNT_ID` = معرّف حسابك (يظهر في لوحة Cloudflare)
4. من الآن كل رفع إلى `main` يُفحص ويُبنى ويُنشر تلقائياً (`.github/workflows/deploy.yml`).

## 5) نسخة احتياطية على قرص D

```bash
cd D:\CPlusTV
pnpm db:backup
```
تُحفظ نسخة كاملة من قاعدة البيانات في `D:\CPlusTV\backups\`. مجلد `backups` مستبعد من Git.

## حدود الخطة المجانية

| الخدمة | الحد |
| --- | --- |
| طلبات الخادم (API) | 100,000 يومياً — الصفحات والصور الثابتة لا تُحسب |
| وقت المعالج | 10ms لكل طلب |
| قاعدة D1 | 5GB، وحدود قراءة/كتابة يومية |
| تخزين KV | حدود كتابة يومية؛ مناسب لرفع الصور والملفات الصوتية |
| Workers AI | حصة يومية مجانية |

إذا تجاوز الموقع حداً يومياً تتوقف وظائف الخادم حتى منتصف الليل بتوقيت غرينتش، وتبقى الصفحات تظهر.
