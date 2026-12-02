# لَمّة — ترقية المزايا الاجتماعية

هذه الترقية **إضافات فقط**: لم يُحذف أو يُعدَّل أي جدول قائم، وكل مزايا لَمّة السابقة باقية كما هي.

## التشغيل بعد التحديث

```bash
pnpm install --frozen-lockfile
# طبّق الجداول الخمسة الجديدة (آمن لإعادة التشغيل، CREATE TABLE IF NOT EXISTS):
mysql "$DATABASE_NAME" < drizzle/0051_lamma_social.sql
pnpm check     # فحص الأنواع
pnpm test      # يتضمن shared/lammaSocial.test.ts و server/lamma-social.test.ts
pnpm build && pnpm start
```

> خذ نسخة احتياطية من قاعدة الإنتاج قبل تطبيق ملف SQL.
> لا مفاتيح API ولا خدمات خارجية جديدة مطلوبة لهذه الترقية.

## ما أُضيف

| الميزة | المسار | الخادم (`trpc.lammaSocial.*`) |
| --- | --- | --- |
| إعادة النشر والاقتباس مع عدّاد وإشعار | زر في كل منشور | `reposts.toggle / quote / state / quotes / byUser` |
| مشاركة رابط المنشور (مشاركة الجهاز أو نسخ) | زر في كل منشور | — |
| موجز «لك» الذكي + «مَن أتابعهم» مع سبب ظهور كل منشور وتحكّم في الاهتمامات | `/lamma/explore` | `feed.list` |
| الوسوم الرائجة والأكثر تفاعلاً (يوم/أسبوع/شهر) | `/lamma/explore` | `explore.trending` |
| حسابات مقترحة (معارف مشتركة + الأكثر متابعة) | `/lamma/explore` والرئيسية | `explore.suggestedUsers` |
| صفحة الوسم | `/lamma/tag/:tag` | يعتمد `lamma.posts.search` |
| ملخص اليوم (آخر 24 ساعة) | `/lamma/digest` | `explore.digest` |
| المجتمعات: إنشاء، انضمام، نشر بالصور، تصنيفات، بحث | `/lamma/communities` و `/lamma/c/:slug` | `communities.*` |
| لوحتي: إحصاءات، آخر 7 أيام، 12 إنجازاً، مستوى ونقاط، خريطة الاهتمامات | `/lamma/me` | `me.dashboard` |
| شريط أقسام لمّة | كل صفحات لمّة | — |
| منشور متعدد الصور (حتى 10) مع معرض قابل للتنقل | نافذة «منشور جديد» وبطاقة المنشور | `media.attach / forPosts / remove` |
| حظر وإلغاء حظر المستخدم من ملفه الشخصي | `/lamma/u/:username` | يعتمد `lamma.blocks.*` القائم |
| مركز المساعدة مع بحث في الأسئلة | `/help` | — |

## إصلاحات في الكود القائم

- **خصوصية:** `lamma.users.profile` كان يعيد البريد الإلكتروني لأي زائر؛ صار يُعاد لصاحب الحساب فقط.
- **ترقيم الصفحات:** زر «عرض المزيد» في موجز الرئيسية وفي الإشعارات كان يرسل مؤشراً بصيغة خاطئة والخادم يرشّح بعد الجلب؛ صار المؤشر رقماً والترشيح داخل الاستعلام.
- النقر على وسم داخل منشور يفتح صفحة الوسم.

## قرارات التصميم

- **الوسوم والترند** تُحسب من نصوص المنشورات الحديثة مباشرة، فلا جدول إضافي ولا حاجة لترحيل المنشورات القديمة.
- **الإنجازات والنقاط** تُحسب من الإحصاءات الفعلية عند الطلب ولا تُخزَّن، فلا تتعارض مع البيانات.
- **منشور المجتمع** هو منشور عادي في `lamma_posts` مربوط بالمجتمع عبر `lamma_community_posts`، فيرث الإعجاب والتعليق والحفظ والإبلاغ.
- **إشعار إعادة النشر/الاقتباس** يستخدم نوع `mention` الموجود مع نص مخصّص، لتجنّب تعديل enum جدول الإشعارات.
- حدود معدّل في الذاكرة لإعادة النشر والاقتباس وإنشاء المجتمعات والنشر فيها، وحد أقصى 5 مجتمعات لكل حساب.

## الملفات

جديدة: `shared/lammaSocial.ts` (+ اختبار)، `server/lamma-social.ts` (+ اختبار)، `drizzle/0051_lamma_social.sql`،
`client/src/components/lamma/{RepostButton,LammaSectionTabs,LammaUi}.tsx`،
`client/src/pages/Lamma{Explore,Tag,Digest,Communities,Community,Dashboard}.tsx`.

معدّلة: `drizzle/schema.ts` (إلحاق 4 جداول)، `docs/cloud-schema.sql` (إلحاق)، `server/routers.ts`، `server/lamma.ts`،
`client/src/App.tsx`، `client/src/components/lamma/{LammaNav,PostCard,LammaShared}.tsx`،
`client/src/pages/{LammaHome,LammaNotifications}.tsx`.

## الفحص على ويندوز

انقر مرتين على `run-check.bat` في جذر المشروع: يثبّت الاعتماديات ثم يشغّل فحص الأنواع واختبارات الواجهة والمنطق والبناء،
ويكتب النتائج في `check-log.txt` و`check-types.txt` و`check-tests.txt` و`check-build.txt`.
اختبارات الخادم (`pnpm test` كاملة) تحتاج `DATABASE_URL` لقاعدة MySQL.

## لم يُنفَّذ بعد

الوضع الفاتح داخل لَمّة، القوائم، المنشورات التعاونية، أرشفة المحادثات، البحث الشامل للموقع،
المساعد الذكي، وإعادة تصميم الصفحة الرئيسية للقناة وبقية أقسام الموقع.
