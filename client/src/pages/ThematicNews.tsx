import { useEffect, useMemo } from "react";
import { Link, useParams } from "wouter";
import { ArrowRight, CalendarDays, ChevronLeft, MapPin, Newspaper, Search, Tag, Trophy } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { NewsCard } from "@/components/NewsCard";

export type ThematicKind = "topic" | "province" | "event";

type MetaDefinition = {
  label: string;
  plural: string;
  description: string;
  icon: typeof Tag;
  basePath: string;
};

const META: Record<ThematicKind, MetaDefinition> = {
  topic: {
    label: "موضوع",
    plural: "الموضوعات",
    description: "تغطية مرتبة زمنيًا لكل الأخبار المنشورة التي تحمل هذا الموضوع.",
    icon: Tag,
    basePath: "/topics",
  },
  province: {
    label: "محافظة",
    plural: "المحافظات",
    description: "أخبار وتقارير قناة سي بلس المرتبطة بهذه المحافظة، من الأحدث إلى الأقدم.",
    icon: MapPin,
    basePath: "/provinces",
  },
  event: {
    label: "حدث",
    plural: "الأحداث",
    description: "ملف موضوعي يجمع أخبار وتحديثات الحدث في صفحة واحدة سهلة المشاركة.",
    icon: Trophy,
    basePath: "/events",
  },
};

const FALLBACK_SHARE_IMAGE = "/media/og-cplus_939be783.webp";

function decodeSlug(slug: string | undefined) {
  if (!slug) return "";
  try {
    return decodeURIComponent(slug).replace(/\s+/g, " ").trim().slice(0, 128);
  } catch {
    return slug.replace(/\s+/g, " ").trim().slice(0, 128);
  }
}

function absoluteUrl(value: string) {
  if (typeof window === "undefined") return value;
  try {
    return new URL(value, window.location.origin).toString();
  } catch {
    return `${window.location.origin}${FALLBACK_SHARE_IMAGE}`;
  }
}

function setMeta(selector: string, content: string) {
  let element = document.querySelector(selector) as HTMLMetaElement | null;
  if (!element) {
    const match = selector.match(/meta\[([^=]+)="([^"]+)"\]/);
    if (!match) return;
    element = document.createElement("meta");
    element.setAttribute(match[1], match[2]);
    document.head.appendChild(element);
  }
  element.content = content;
}

function useThematicSeo(kind: ThematicKind, value: string, title: string, description: string, imageUrl?: string) {
  useEffect(() => {
    if (!value || typeof document === "undefined") return;
    const canonical = new URL(window.location.href);
    canonical.search = "";
    canonical.hash = "";
    const canonicalUrl = canonical.toString();
    const shareImage = absoluteUrl(imageUrl || FALLBACK_SHARE_IMAGE);
    const pageTitle = title || `${META[kind].label}: ${value} — قناة سي بلس الفضائية`;
    const pageDescription = description || META[kind].description;

    document.title = pageTitle;
    setMeta('meta[name="description"]', pageDescription);
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', pageDescription);
    setMeta('meta[property="og:url"]', canonicalUrl);
    setMeta('meta[property="og:type"]', "website");
    setMeta('meta[property="og:locale"]', "ar_IQ");
    setMeta('meta[property="og:image"]', shareImage);
    setMeta('meta[property="og:image:alt"]', pageTitle);
    setMeta('meta[name="twitter:card"]', "summary_large_image");
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', pageDescription);
    setMeta('meta[name="twitter:image"]', shareImage);
    setMeta('meta[name="twitter:url"]', canonicalUrl);

    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement("link");
      canonicalLink.rel = "canonical";
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;

    const scriptId = "thematic-news-jsonld";
    let jsonLd = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!jsonLd) {
      jsonLd = document.createElement("script");
      jsonLd.id = scriptId;
      jsonLd.type = "application/ld+json";
      document.head.appendChild(jsonLd);
    }
    jsonLd.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: pageTitle,
      description: pageDescription,
      url: canonicalUrl,
      image: shareImage,
      inLanguage: "ar",
      isPartOf: {
        "@type": "WebSite",
        name: "CPlus TV - قناة سي بلس الفضائية",
        url: window.location.origin,
      },
      about: {
        "@type": "Thing",
        name: value,
        description: `${META[kind].label} ${value}`,
      },
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: window.location.origin + "/" },
          { "@type": "ListItem", position: 2, name: META[kind].plural, item: window.location.origin + META[kind].basePath },
          { "@type": "ListItem", position: 3, name: value, item: canonicalUrl },
        ],
      },
    });

    return () => {
      document.title = "CPlus TV - قناة سي بلس الفضائية | بث مباشر وأخبار عاجلة";
      document.getElementById(scriptId)?.remove();
    };
  }, [description, imageUrl, kind, title, value]);
}

export default function ThematicNews({ kind }: { kind: ThematicKind }) {
  const params = useParams<{ slug: string }>();
  const value = useMemo(() => decodeSlug(params.slug), [params.slug]);
  const input = useMemo(() => ({ kind, value, limit: 24 }), [kind, value]);
  const taxonomyInput = useMemo(() => ({ kind, limit: 18 }), [kind]);
  const { data, isLoading, isError } = trpc.newsCollection.useQuery(input, { enabled: Boolean(value), retry: false });
  const { data: taxonomy = [] } = trpc.newsTaxonomy.useQuery(taxonomyInput, { enabled: Boolean(value) });
  const meta = META[kind];
  const Icon = meta.icon;
  const items = data?.items ?? [];
  const imageUrl = items.find((item) => Boolean(item.imageUrl))?.imageUrl || undefined;

  useThematicSeo(kind, value, data?.title || "", data?.description || "", imageUrl);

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
            <div><p className="text-lg font-black">CPlus Newsroom</p><p className="text-xs text-white/60">استكشاف {meta.plural}</p></div>
          </div>
        </div>
      </header>

      <section className="border-b border-[#FFD015]/15 bg-[radial-gradient(circle_at_top_right,_rgba(34,37,144,0.78),_transparent_44%)] py-12 sm:py-16">
        <div className="container">
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/55">
            <Link href="/" className="transition hover:text-[#FFD015]">الرئيسية</Link>
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <Link href={meta.basePath} className="transition hover:text-[#FFD015]">{meta.plural}</Link>
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="text-white/80">{value || "..."}</span>
          </div>
          <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#FFD015]/35 bg-[#FFD015]/10 px-3 py-1 text-xs font-black text-[#FFD015]"><Icon className="h-3.5 w-3.5" aria-hidden="true" />{meta.label}</span>
          <h1 className="mt-5 max-w-4xl break-words text-3xl font-black tracking-tight sm:text-5xl">{value || `صفحة ${meta.label}`}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-8 text-white/70 sm:text-base">{data?.description || meta.description}</p>
          <div className="mt-7 flex flex-wrap gap-2" aria-label={`روابط ${meta.plural}`}>
            {taxonomy.length > 0 ? taxonomy.map((entry) => (
              <Link key={entry} href={`${meta.basePath}/${encodeURIComponent(entry)}`} className={`inline-flex min-h-10 items-center rounded-full border px-3 py-1 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${entry === value ? "border-[#FFD015] bg-[#FFD015] text-[#171a61]" : "border-white/15 bg-white/[0.04] text-white/75 hover:border-[#FFD015]/60 hover:text-[#FFD015]"}`}>
                {entry}
              </Link>
            )) : <span className="text-xs text-white/45">لا توجد تصنيفات أخرى منشورة بعد.</span>}
          </div>
        </div>
      </section>

      <section className="container py-10 sm:py-14">
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="جاري تحميل الأخبار">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-80 animate-pulse rounded-3xl border border-white/10 bg-white/5" />)}</div>
        ) : isError ? (
          <div role="alert" className="rounded-3xl border border-red-300/25 bg-red-400/10 px-6 py-10 text-center text-red-100">تعذر تحميل هذه الصفحة الآن. يرجى المحاولة لاحقًا.</div>
        ) : !value ? (
          <div className="rounded-3xl border border-dashed border-white/20 bg-white/[0.03] px-6 py-16 text-center"><Search className="mx-auto h-10 w-10 text-[#FFD015]" aria-hidden="true" /><h2 className="mt-4 text-xl font-black">التصنيف غير صالح</h2><p className="mx-auto mt-2 max-w-md text-sm leading-7 text-white/60">استخدم رابطًا يتضمن موضوعًا أو محافظة أو حدثًا واضحًا.</p></div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/20 bg-white/[0.03] px-6 py-16 text-center"><Newspaper className="mx-auto h-10 w-10 text-[#FFD015]" aria-hidden="true" /><h2 className="mt-4 text-xl font-black">لا توجد أخبار منشورة بهذا التصنيف بعد</h2><p className="mx-auto mt-2 max-w-md text-sm leading-7 text-white/60">ستظهر الأخبار هنا تلقائيًا عندما يضيف فريق التحرير هذا التصنيف إلى خبر منشور.</p><Link href="/news" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#FFD015] px-4 py-2 text-sm font-black text-[#171a61] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Newspaper className="h-4 w-4" aria-hidden="true" />عرض كل الأخبار</Link></div>
        ) : (
          <>
            <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-[#FFD015]/20 bg-[#FFD015]/[0.06] px-4 py-3 text-sm text-white/75"><span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[#FFD015]" aria-hidden="true" />{items.length} خبرًا في هذه الصفحة</span><span className="text-xs text-white/45">الأحدث أولًا</span></div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((item, index) => <NewsCard key={item.id} item={item} theme="dark" priority={index < 3} />)}</div>
          </>
        )}
      </section>
    </main>
  );
}
