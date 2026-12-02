import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight, BarChart3, Camera, ImageOff, Images, Info, Newspaper } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { NewsCard } from "@/components/NewsCard";

export type NewsCollectionKind = "top" | "gallery" | "infographics";

export function collectionGridClass(kind: NewsCollectionKind, itemCount: number) {
  const base = "grid grid-cols-1 gap-5";
  if (kind === "infographics" && itemCount === 1) {
    return `${base} mx-auto w-full max-w-2xl sm:grid-cols-1 lg:grid-cols-1`;
  }
  return `${base} sm:grid-cols-2 lg:grid-cols-3`;
}

const collectionMeta: Record<NewsCollectionKind, { eyebrow: string; title: string; description: string; icon: typeof BarChart3; emptyTitle: string; emptyBody: string }> = {
  top: {
    eyebrow: "اختيارات القرّاء",
    title: "الأكثر قراءة هذا الأسبوع",
    description: "ترتيب أسبوعي يستند إلى عدد قراءات الأخبار المنشورة، حتى تصل إلى أبرز ما تابعه جمهور قناة سي بلس.",
    icon: BarChart3,
    emptyTitle: "لا توجد قراءات كافية بعد",
    emptyBody: "سيظهر ترتيب الأكثر قراءة هنا مع تفاعل الجمهور مع الأخبار المنشورة.",
  },
  gallery: {
    eyebrow: "من عدسة CPlus",
    title: "الأخبار المصوّرة",
    description: "تصفح التغطيات التي تتضمن صورًا مرافقة، وافتح كل خبر داخل الموقع للاطلاع على سياقه الكامل.",
    icon: Camera,
    emptyTitle: "لا توجد تغطيات مصوّرة بعد",
    emptyBody: "ستظهر هنا الأخبار التي يضيف فريق التحرير إليها صورة مرافقة.",
  },
  infographics: {
    eyebrow: "الأرقام في صورة",
    title: "إنفوجرافيك CPlus",
    description: "بطاقات موحّدة للأخبار التي يحددها فريق التحرير كإنفوجرافيك، لتسهيل قراءة المعلومات البصرية المهمة.",
    icon: Images,
    emptyTitle: "لا يوجد إنفوجرافيك منشور بعد",
    emptyBody: "عند وسم خبر كإنفوجرافيك من لوحة التحكم، سيظهر في هذه الصفحة تلقائيًا.",
  },
};

export default function NewsCollections({ kind }: { kind: NewsCollectionKind }) {
  const { data: news = [], isLoading, isError } = trpc.content.news.useQuery();
  const { data: weeklyTopNews = [] } = trpc.topContent.weeklyTopNews.useQuery(undefined, { enabled: kind === "top" });
  const meta = collectionMeta[kind];
  const Icon = meta.icon;

  const items = useMemo(() => {
    if (kind === "top") return weeklyTopNews;
    if (kind === "gallery") return news.filter(item => Boolean(item.imageUrl));
    return news.filter(item => item.isInfographic);
  }, [kind, news, weeklyTopNews]);

  return (
    <main dir="rtl" className="cplus-spatial min-h-screen bg-[#090b2b] font-[Cairo] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#12164a]/95 backdrop-blur-xl">
        <div className="container flex min-h-20 items-center justify-between gap-4">
          <Link href="/news" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold text-white transition hover:border-[#FFD015]/70 hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            أرشيف الأخبار
          </Link>
          <div className="flex items-center gap-3 text-left">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFD015] text-[#222590] shadow-lg shadow-[#FFD015]/15"><Icon className="h-5 w-5" aria-hidden="true" /></div>
            <div><p className="text-lg font-black">CPlus Newsroom</p><p className="text-xs text-white/60">قناة سي بلس الفضائية</p></div>
          </div>
        </div>
      </header>

      <section className="border-b border-[#FFD015]/15 bg-[radial-gradient(circle_at_top_right,_rgba(34,37,144,0.78),_transparent_44%)] py-12 sm:py-16">
        <div className="container">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#FFD015]/35 bg-[#FFD015]/10 px-3 py-1 text-xs font-black text-[#FFD015]"><Icon className="h-3.5 w-3.5" aria-hidden="true" />{meta.eyebrow}</span>
          <h1 className="mt-5 max-w-3xl text-3xl font-black tracking-tight sm:text-5xl">{meta.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-8 text-white/70 sm:text-base">{meta.description}</p>
          <nav aria-label="استكشاف الأخبار" className="mt-7 flex flex-wrap gap-2">
            <Link href="/most-read" className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${kind === "top" ? "border-[#FFD015] bg-[#FFD015] text-[#171a61]" : "border-white/15 bg-white/[0.03] text-white/80 hover:border-[#FFD015]/60 hover:text-[#FFD015]"}`}><BarChart3 className="h-4 w-4" aria-hidden="true" />الأكثر قراءة</Link>
            <Link href="/gallery" className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${kind === "gallery" ? "border-[#FFD015] bg-[#FFD015] text-[#171a61]" : "border-white/15 bg-white/[0.03] text-white/80 hover:border-[#FFD015]/60 hover:text-[#FFD015]"}`}><Camera className="h-4 w-4" aria-hidden="true" />الأخبار المصوّرة</Link>
            <Link href="/infographics" className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${kind === "infographics" ? "border-[#FFD015] bg-[#FFD015] text-[#171a61]" : "border-white/15 bg-white/[0.03] text-white/80 hover:border-[#FFD015]/60 hover:text-[#FFD015]"}`}><Images className="h-4 w-4" aria-hidden="true" />إنفوجرافيك</Link>
          </nav>
        </div>
      </section>

      <section className="container py-10 sm:py-14">
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-80 animate-pulse rounded-3xl border border-white/10 bg-white/5" />)}</div>
        ) : isError ? (
          <div role="alert" className="rounded-3xl border border-red-300/25 bg-red-400/10 px-6 py-10 text-center text-red-100">تعذر تحميل هذه الصفحة الآن. يرجى المحاولة لاحقًا.</div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/20 bg-white/[0.03] px-6 py-16 text-center"><ImageOff className="mx-auto h-10 w-10 text-[#FFD015]" aria-hidden="true" /><h2 className="mt-4 text-xl font-black">{meta.emptyTitle}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-7 text-white/60">{meta.emptyBody}</p><Link href="/news" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#FFD015] px-4 py-2 text-sm font-black text-[#171a61] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Newspaper className="h-4 w-4" aria-hidden="true" />عرض كل الأخبار</Link></div>
        ) : (
          <>
            {kind === "infographics" && <aside className="mb-6 flex items-start gap-3 rounded-2xl border border-[#FFD015]/25 bg-[#FFD015]/[0.07] p-4 text-sm leading-7 text-white/75"><Info className="mt-1 h-5 w-5 shrink-0 text-[#FFD015]" aria-hidden="true" />كل بطاقة إنفوجرافيك تتبع قالبًا موحّدًا: وسم واضح، عنوان موجز، وصورة مرافقة، مع رابط إلى السياق التحريري الكامل.</aside>}
            <div className={collectionGridClass(kind, items.length)}>{items.map((item, index) => <NewsCard key={item.id} item={item} theme="dark" priority={index < 3} />)}</div>
          </>
        )}
      </section>
    </main>
  );
}
