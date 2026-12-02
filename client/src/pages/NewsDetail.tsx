import MobileNavMenu from "@/components/MobileNavMenu";
/**
 * News detail page — full news article view for CPlus TV
 * Route: /news/:id
 */
import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Calendar, Clock3, Loader2, AlertTriangle, Newspaper, Facebook, Twitter, Link2, Copy, Play, Eye, ThumbsUp, MessageCircle, Reply, ChevronLeft, ChevronRight, Images, HeartHandshake, BarChart3, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Skeleton } from "@/components/ui/skeleton";

type GalleryItem = { url: string; caption?: string };
type InfographicFact = { label: string; value: string };

type PollOption = { label: string };

/** Interactive poll widget (X-poll style): one vote per device, live results. */
function PollWidget({ pollId, poll, voteMut }: { pollId: number; poll: { id: number; question: string; options: PollOption[]; votes: number[]; total: number }; voteMut: ReturnType<typeof trpc.content.voteNewsPoll.useMutation> }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const total = poll.total;
  const showResults = total > 0;
  return (
    <section aria-label="استطلاع رأي" className="mt-5 rounded-2xl border border-[#222590]/15 bg-[#f7f8ff] p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-[#FFD015]" />
        <p className="text-sm font-black text-[#222590]">استطلاع رأي</p>
      </div>
      <p className="mb-4 font-black leading-relaxed text-gray-800">{poll.question}</p>
      <div className="space-y-2">
        {poll.options.map((option, index) => {
          const votes = poll.votes[index] ?? 0;
          const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
          const selected = chosen === index;
          return (
            <button
              key={`${option.label}-${index}`}
              type="button"
              disabled={showResults && !selected || voteMut.isPending}
              onClick={() => {
                setChosen(index);
                voteMut.mutate({ pollId, optionIndex: index });
              }}
              className={`relative w-full overflow-hidden rounded-xl border-2 text-right transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${
                selected
                  ? "border-[#222590] bg-[#222590] text-white"
                  : showResults
                    ? "border-[#222590]/15 bg-white text-gray-700"
                    : "border-[#222590]/15 bg-white text-gray-700 hover:border-[#222590]"
              }`}
            >
              {showResults && (
                <motion.div
                  className="absolute inset-y-0 right-0 bg-[#FFD015]/25"
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                />
              )}
              <span className="relative flex items-center justify-between px-4 py-2.5 text-sm font-bold">
                <span>{option.label}</span>
                {showResults && (
                  <span className={`text-xs font-black ${selected ? "text-[#FFD015]" : "text-[#222590]"}`}>
                    {pct}%
                    <span className="mr-1 text-gray-400">({votes})</span>
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {total > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-gray-500">
          <TrendingUp className="w-3.5 h-3.5" />
          شارك {total} {total === 1 ? "مشاهد" : "مشاهد"} في هذا الاستطلاع
        </p>
      )}
      {voteMut.isSuccess && !voteMut.data.recorded && (
        <p className="mt-3 text-center text-xs font-bold text-[#222590]">تم احتساب تصويتك السابق لهذا الاستطلاع</p>
      )}
    </section>
  );
}

function readEditorialJson<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export default function NewsDetail() {
  const params = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const id = Number(params.id);
  const [imageFailed, setImageFailed] = useState(false);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [failedGalleryUrls, setFailedGalleryUrls] = useState<string[]>([]);

  const { data, isLoading } = trpc.content.newsDetail.useQuery(
    { id },
    { enabled: !Number.isNaN(id), retry: false },
  );

  useEffect(() => {
    if (data?.notFound) {
      toast.error("الخبر غير موجود");
    }
  }, [data?.notFound]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setImageFailed(false);
    setActiveGalleryIndex(0);
    setFailedGalleryUrls([]);
  }, [id]);

  // Dynamic SEO meta tags for the news article
  useEffect(() => {
    if (!data || data.notFound) return;
    const n = data.news;
    const fullTitle = `${n.title} | CPlus TV قناة سي بلس الفضائية`;
    const desc = (n.fullContent || n.description || n.title).slice(0, 200);
    const canonical = window.location.origin + window.location.pathname;
    const shareImage = `${window.location.origin}/api/share/news/${n.id}.png`;

    document.title = fullTitle;

    // Apply a meta tag: matches by full CSS selector (which carries the correct attribute)
    const setMeta = (selector: string, content: string) => {
      if (!content) return;
      let el = document.querySelector(selector);
      if (!el) {
        // Extract the attribute from the selector, e.g. meta[property="og:title"] → property=og:title
        const m = selector.match(/meta\[([\w-]+)="([^"]+)"\]/);
        if (!m) return;
        el = document.createElement("meta");
        el.setAttribute(m[1], m[2]);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta('meta[property="og:title"]', n.title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:url"]', canonical);
    setMeta('meta[property="og:type"]', "article");
    setMeta('meta[property="og:image"]', shareImage);
    setMeta('meta[property="og:image:alt"]', n.title);
    setMeta('meta[property="og:image:width"]', '1200');
    setMeta('meta[property="og:image:height"]', '630');
    setMeta('meta[name="description"]', desc);
    setMeta('meta[name="twitter:card"]', "summary_large_image");
    setMeta('meta[name="twitter:title"]', n.title);
    setMeta('meta[name="twitter:description"]', desc);
    setMeta('meta[name="twitter:image"]', shareImage);
    setMeta('meta[name="twitter:image:alt"]', n.title);

    // Canonical link
    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = canonical;

    // JSON-LD structured data for NewsArticle
    let script = document.getElementById("news-jsonld") as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = "news-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: n.title,
      image: [shareImage],
      datePublished: new Date(n.createdAt).toISOString(),
      publisher: {
        "@type": "Organization",
        name: "CPlus TV - قناة سي بلس الفضائية",
      },
      description: desc,
      mainEntityOfPage: canonical,
    });

    return () => {
      // Restore default title when leaving
      document.title = "CPlus TV - قناة سي بلس الفضائية";
      const scriptEl = document.getElementById("news-jsonld");
      if (scriptEl) scriptEl.remove();
    };
  }, [data]);

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const title = data && !data.notFound ? data.news.title : "";

  // Proposed videos section
  const { data: relatedData } = trpc.topContent.videos.useQuery();
  const relatedVideos = (relatedData || []).filter((v) => v.id !== id).slice(0, 3);

  // Related news from the same category (fallback: latest other news)
  const { data: relatedNewsData } = trpc.newsRelated.useQuery({ id }, { enabled: !Number.isNaN(id) });
  const relatedNews = (relatedNewsData || []).slice(0, 4);

  // Reader engagement: like & thanks reactions (no sign-in required) + poll
  const { data: reactionsData } = trpc.content.newsReactions.useQuery({ id }, { enabled: !Number.isNaN(id), refetchInterval: 10_000 });
  const { data: pollData } = trpc.content.newsPoll.useQuery({ newsId: id }, { enabled: !Number.isNaN(id) });
  const reactMut = trpc.content.reactNews.useMutation({
    onSuccess: () => {
      utils.content.newsReactions.invalidate({ id });
    },
    onError: (err) => toast.error(err.message || "تعذر تسجيل تفاعلك، حاول مجدداً"),
  });

  // Advanced comments with nested replies
  const { data: commentsData } = trpc.newsComments.list.useQuery({ newsId: id }, { enabled: !Number.isNaN(id) });
  const [commentAuthor, setCommentAuthor] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const utils = trpc.useUtils();
  const voteMut = trpc.content.voteNewsPoll.useMutation({
    onSuccess: () => {
      utils.content.newsPoll.invalidate({ newsId: id });
    },
    onError: (err) => toast.error(err.message || "تعذر تسجيل تصويتك، حاول مجدداً"),
  });


  const refreshComments = () => utils.newsComments.list.invalidate({ newsId: id });
  const addCommentMut = trpc.newsComments.add.useMutation({
    onSuccess: () => {
      setCommentBody("");
      refreshComments();
      toast.success("تم إرسال تعليقك");
    },
    onError: () => toast.error("تعذر إرسال التعليق، حاول مجددًا"),
  });
  const addReplyMut = trpc.newsComments.add.useMutation({
    onSuccess: () => {
      setReplyBody("");
      setReplyingTo(null);
      refreshComments();
      toast.success("تم إرسال ردك");
    },
    onError: () => toast.error("تعذر إرسال الرد"),
  });
  const likeMut = trpc.newsComments.like.useMutation({
    onError: () => toast.error("تعذر التفاعل مع التعليق"),
  });
  const rootComments = (commentsData || []).filter((c) => !c.parentId);

  const recordView = trpc.topContent.recordNewsView.useMutation();
  const recordSiteEvent = trpc.analytics.record.useMutation();
  useEffect(() => {
    if (!Number.isNaN(id)) {
      recordView.mutate({ id });
      recordSiteEvent.mutate({ eventType: "open_news" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("تم نسخ رابط الخبر");
    } catch {
      toast.error("تعذر نسخ الرابط");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen cplus-spatial bg-white py-10" dir="rtl">
        <div className="container max-w-3xl">
          <Skeleton className="h-10 w-64 mb-6 bg-gray-100" />
          <Skeleton className="h-72 w-full rounded-2xl bg-gray-100 mb-6" />
          <Skeleton className="h-6 w-full mb-3 bg-gray-100" />
          <Skeleton className="h-6 w-5/6 mb-3 bg-gray-100" />
          <Skeleton className="h-6 w-4/6 bg-gray-100" />
        </div>
      </div>
    );
  }

  if (!data || data.notFound) {
    return (
      <div className="min-h-screen cplus-spatial bg-white flex items-center justify-center p-4" dir="rtl">
        <div className="text-center">
          <AlertTriangle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-gray-700 mb-2">الخبر غير موجود</h1>
          <p className="text-sm text-gray-400 mb-6">ربما تم حذف الخبر أو أن الرابط غير صحيح</p>
          <Button
            onClick={() => navigate("/")}
            className="bg-[#222590] hover:bg-[#1a1d70] text-white font-bold px-6 rounded-xl"
          >
            <ArrowRight className="w-4 h-4 ml-2" />
            العودة للصفحة الرئيسية
          </Button>
        </div>
      </div>
    );
  }

  const news = data.news;
  const galleryItems = readEditorialJson<GalleryItem>(news.mediaItemsJson).filter((item) => Boolean(item?.url));
  const infographicFacts = readEditorialJson<InfographicFact>(news.infographicFactsJson).filter((item) => Boolean(item?.label && item?.value));
  const activeGalleryItem = galleryItems[activeGalleryIndex];
  const articleText = (news.fullContent || news.description || news.title).replace(/\s+/g, " ").trim();
  const readMinutes = Math.max(1, Math.ceil(articleText.split(" ").filter(Boolean).length / 180));
  const createdAt = new Date(news.createdAt);
  const updatedAt = new Date(news.updatedAt);
  const wasUpdated = updatedAt.getTime() - createdAt.getTime() > 60_000;
  const isNew = Date.now() - createdAt.getTime() <= 86400000;

  return (
    <div className="min-h-screen cplus-spatial bg-white" dir="rtl">
      {/* Header */}
      <header className="bg-[#222590] shadow-lg sticky top-0 z-50">
        <div className="container py-3 flex items-center justify-between">
          <button onClick={() => navigate("/")} className="flex min-h-11 items-center gap-2 rounded-lg px-2 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
            <ArrowRight className="w-4 h-4 text-[#FFD015] group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold text-white/90">العودة للرئيسية</span>
          </button>
          <div className="flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-[#FFD015]" />
            <span className="font-black text-white">CPlus TV</span>
            <span className="text-[#FFD015] font-black">سي بلس الفضائية</span>
          </div>
        </div>
          <MobileNavMenu />
      </header>

      {/* Article */}
      <motion.article
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="container max-w-3xl py-10"
      >
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {isNew && (
            <span className="cplus-news-badge-new rounded-full bg-gradient-to-r from-[#FFD015] to-[#ffb300] px-3 py-1 text-xs font-black text-[#16184d] shadow-md shadow-[#FFD015]/40">
              جديد
            </span>
          )}
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-[#222590] leading-relaxed mb-4">
          {news.title}
        </h1>
        {/* Invisible h2 for accessibility + SEO */}
        <h2 className="sr-only">{news.title}</h2>

        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            نُشر في {createdAt.toLocaleDateString("ar-IQ", {
              year: "numeric",
              month: "long",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
          <span className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5 text-[#222590]" />وقت القراءة: {readMinutes} {readMinutes === 1 ? "دقيقة" : "دقائق"}</span>
          {wasUpdated && (
            <span className="flex items-center gap-1 text-[#222590]"><Calendar className="h-3.5 w-3.5" />آخر تحديث: {updatedAt.toLocaleDateString("ar-IQ", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
          )}
        </div>

        {news.imageUrl && !imageFailed ? (
          <div className="rounded-2xl overflow-hidden mb-8 bg-[#111548] shadow-md">
            <img src={news.imageUrl} alt={news.title} className="w-full object-cover" loading="eager" decoding="async" sizes="(min-width: 1024px) 768px, 100vw" onError={() => setImageFailed(true)} />
          </div>
        ) : (
          <div className="mb-8 flex aspect-[16/7] items-center justify-center rounded-2xl bg-gradient-to-br from-[#222590] to-[#111548] text-center text-white/75 shadow-md">
            <Newspaper className="ml-2 h-6 w-6 text-[#FFD015]" />
            <span className="text-sm font-bold">صورة الخبر غير متاحة</span>
          </div>
        )}

        {news.description && (
          <div className="prose prose-sm max-w-none text-gray-700 leading-loose whitespace-pre-line mb-4">
            {news.description}
          </div>
        )}

        {news.fullContent && (
          <div className="prose prose-sm max-w-none text-gray-700 leading-loose whitespace-pre-line border-t border-gray-100 pt-6">
            {news.fullContent}
          </div>
        )}

        {news.isInfographic && (news.infographicLead || infographicFacts.length > 0) && (
          <section aria-labelledby="infographic-title" className="mt-8 overflow-hidden rounded-2xl border border-[#222590]/15 bg-[#f7f8ff] shadow-sm">
            <div className="border-b border-[#222590]/10 bg-[#222590] px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <Newspaper className="h-5 w-5 text-[#FFD015]" />
                <h2 id="infographic-title" className="font-black">البيانات في لمحة</h2>
              </div>
              {news.infographicLead && <p className="mt-2 text-sm leading-6 text-white/80">{news.infographicLead}</p>}
            </div>
            {infographicFacts.length > 0 && (
              <dl className="grid grid-cols-1 gap-px bg-[#222590]/10 sm:grid-cols-2">
                {infographicFacts.map((fact, index) => (
                  <div key={`${fact.label}-${index}`} className="bg-white px-5 py-4">
                    <dt className="text-xs font-bold text-[#222590]/65">{fact.label}</dt>
                    <dd className="mt-1 text-lg font-black text-[#222590]">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        {galleryItems.length > 0 && activeGalleryItem && (
          <section aria-labelledby="gallery-title" className="mt-8 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="gallery-title" className="flex items-center gap-2 font-black text-[#222590]">
                <Images className="h-5 w-5 text-[#FFD015]" />
                معرض الصور
              </h2>
              <span className="text-xs font-bold text-gray-500">{activeGalleryIndex + 1} / {galleryItems.length}</span>
            </div>
            <div className="relative overflow-hidden rounded-xl bg-[#111548]">
              {!failedGalleryUrls.includes(activeGalleryItem.url) ? (
                <img
                  src={activeGalleryItem.url}
                  alt={activeGalleryItem.caption || `صورة مرافقة للخبر ${activeGalleryIndex + 1}`}
                  loading="lazy"
                  decoding="async"
                  sizes="(min-width: 1024px) 768px, 100vw"
                  className="aspect-[16/9] w-full object-contain"
                  onError={() => setFailedGalleryUrls((urls) => urls.includes(activeGalleryItem.url) ? urls : [...urls, activeGalleryItem.url])}
                />
              ) : (
                <div className="flex aspect-[16/9] items-center justify-center text-sm font-bold text-white/70">
                  <Images className="ml-2 h-5 w-5 text-[#FFD015]" />
                  الصورة المرافقة غير متاحة
                </div>
              )}
              {galleryItems.length > 1 && (
                <>
                  <button type="button" aria-label="الصورة السابقة" onClick={() => setActiveGalleryIndex((index) => (index - 1 + galleryItems.length) % galleryItems.length)} className="absolute right-3 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#111548]/80 text-white transition hover:bg-[#222590] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <button type="button" aria-label="الصورة التالية" onClick={() => setActiveGalleryIndex((index) => (index + 1) % galleryItems.length)} className="absolute left-3 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#111548]/80 text-white transition hover:bg-[#222590] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
            {activeGalleryItem.caption && <p className="mt-3 text-sm leading-6 text-gray-600">{activeGalleryItem.caption}</p>}
            {galleryItems.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2" aria-label="اختيار صورة من المعرض">
                {galleryItems.map((item, index) => (
                  <button key={`${item.url}-${index}`} type="button" onClick={() => setActiveGalleryIndex(index)} aria-label={`عرض الصورة ${index + 1}`} aria-current={index === activeGalleryIndex ? "true" : undefined} className={`h-2.5 w-2.5 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590] ${index === activeGalleryIndex ? "bg-[#FFD015]" : "bg-[#222590]/20 hover:bg-[#222590]/45"}`} />
                ))}
              </div>
            )}
          </section>
        )}

        <aside aria-label="مصدر الخبر" className="mt-7 rounded-2xl border border-[#222590]/10 bg-[#f7f8ff] px-5 py-4 text-sm text-[#222590]">
          <p className="font-black">التحرير والمصدر</p>
          <p className="mt-1 leading-6 text-[#222590]/75">غرفة أخبار قناة سي بلس الفضائية{news.category ? ` — قسم ${news.category}` : ""}.</p>
        </aside>

        {/* Engagement: like & thanks without sign-in */}
        <section aria-label="تفاعل مع الخبر" className="mt-5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <p className="mb-3 text-sm font-bold text-gray-700 flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-[#FFD015]" />
            ما رأيك بهذا الخبر؟
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => reactMut.mutate({ id, type: "like" })}
              disabled={reactMut.isPending}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#222590]/15 bg-[#f7f8ff] px-4 text-sm font-black text-[#222590] transition-all hover:border-[#222590] hover:bg-[#222590] hover:text-white active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"
            >
              <ThumbsUp className="w-4 h-4" />
              إعجاب
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-black text-[#222590] shadow-sm">{(reactionsData as { like: number; thanks: number } | undefined)?.like ?? 0}</span>
            </button>
            <button
              onClick={() => reactMut.mutate({ id, type: "thanks" })}
              disabled={reactMut.isPending}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#FFD015]/40 bg-[#fffbeb] px-4 text-sm font-black text-[#7a5c00] transition-all hover:border-[#FFD015] hover:bg-[#FFD015] hover:text-[#3b2f00] active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
            >
              <HeartHandshake className="w-4 h-4" />
              شكراً
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-black text-[#7a5c00] shadow-sm">{(reactionsData as { like: number; thanks: number } | undefined)?.thanks ?? 0}</span>
            </button>
          </div>
          {reactMut.isSuccess && (
            <p className="mt-3 text-center text-xs font-bold text-[#222590] animate-in fade-in slide-in-from-bottom-1">
              {reactMut.data.recorded ? "تم تسجيل تفاعلك، شكراً لك" : "شكراً، تم احتساب تفاعلك السابق"}
            </p>
          )}
        </section>

        {/* Interactive poll */}
        {pollData && pollData.options.length > 0 && <PollWidget pollId={pollData.id} poll={pollData} voteMut={voteMut} />}

        {/* Related News (same category) */}
        {relatedNews.length > 0 && (
          <div className="mt-12 pt-8 border-t border-gray-100">
            <h2 className="text-lg font-black text-[#222590] mb-4 flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-[#FFD015]" />
              أخبار ذات صلة
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {relatedNews.map((rn) => (
                <button
                  key={rn.id}
                  onClick={() => {
                    window.scrollTo(0, 0);
                    navigate(`/news/${rn.id}`);
                  }}
                  className="text-right rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
                >
                  {rn.imageUrl ? (
                    <img src={rn.imageUrl} alt={rn.title} className="w-full aspect-video object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full aspect-video bg-gradient-to-br from-[#222590] to-[#0f1130] flex items-center justify-center">
                      <Newspaper className="w-6 h-6 text-[#FFD015]" />
                    </div>
                  )}
                  <div className="p-3">
                    <p className="text-xs font-bold text-gray-800 line-clamp-2 mb-1">{rn.title}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#222590]/10 text-[#222590] font-bold">
                        {rn.category ?? "أخبار"}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        {new Date(rn.createdAt).toLocaleDateString("ar-IQ", { month: "short", day: "numeric" })}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Related Videos */}
        {relatedVideos.length > 0 && (
          <div className="mt-12 pt-8 border-t border-gray-100">
            <h2 className="text-lg font-black text-[#222590] mb-4 flex items-center gap-2">
              <Play className="w-5 h-5 text-[#FFD015]" />
              فيديوهات قد تهمك
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {relatedVideos.map((v) => (
                <div key={v.id} className="rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm hover:shadow-md transition-shadow">
                  <div className="aspect-video bg-black">
                    <iframe
                      className="w-full h-full"
                      src={`https://www.youtube.com/embed/${v.youtubeId}`}
                      title={v.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      loading="lazy"
                    />
                  </div>
                  <div className="p-3">
                    <p className="text-xs font-bold text-gray-800 line-clamp-2 mb-1">{v.title}</p>
                    <p className="text-[10px] text-gray-400 flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      {v.views} مشاهدة
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Advanced Comments */}
        <div className="mt-12 pt-8 border-t border-gray-100">
          <h2 className="text-lg font-black text-[#222590] mb-4 flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#FFD015]" />
            التعليقات ({rootComments.length})
          </h2>

          {/* Add comment form */}
          <div className="bg-gray-50 rounded-2xl p-4 mb-6">
            <Input
              value={commentAuthor}
              onChange={(e) => setCommentAuthor(e.target.value)}
              placeholder="الاسم (اختياري)"
              className="mb-3 bg-white border-gray-200"
            />
            <Textarea
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="اكتب تعليقك..."
              className="mb-3 bg-white border-gray-200 min-h-[80px] resize-none"
            />
            <Button
              onClick={() => {
                if (!commentBody.trim()) {
                  toast.error("يرجى كتابة تعليق أولًا");
                  return;
                }
                addCommentMut.mutate({ newsId: id, authorName: commentAuthor.trim() || "مشاهد", body: commentBody.trim() });
              }}
              disabled={addCommentMut.isPending}
              className="bg-[#222590] hover:bg-[#1a1d70] text-white font-bold rounded-xl"
            >
              {addCommentMut.isPending ? <Loader2 className="w-4 h-4 animate-spin ml-2" /> : null}
              إرسال التعليق
            </Button>
          </div>

          {/* Comments list */}
          <div className="space-y-4">
            <AnimatePresence>
              {rootComments.map((c) => (
                <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-bold text-[#222590]">{c.authorName}</p>
                    <span className="text-[10px] text-gray-400">
                      {new Date(c.createdAt).toLocaleDateString("ar-IQ", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed mb-3">{c.body}</p>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => likeMut.mutate({ id: c.id })}
                      className="flex items-center gap-1 text-xs text-gray-500 hover:text-[#222590] transition-colors"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>{c.likeCount}</span>
                    </button>
                    <button
                      onClick={() => setReplyingTo(replyingTo === c.id ? null : c.id)}
                      className="flex items-center gap-1 text-xs text-gray-500 hover:text-[#222590] transition-colors"
                    >
                      <Reply className="w-3.5 h-3.5" />
                      رد
                    </button>
                  </div>
                  {replyingTo === c.id && (
                    <div className="mt-3 bg-gray-50 rounded-xl p-3">
                      <Textarea
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder={`رد على ${c.authorName}...`}
                        className="bg-white border-gray-200 min-h-[60px] resize-none mb-2"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            if (!replyBody.trim()) return;
                            addReplyMut.mutate({ newsId: id, authorName: commentAuthor.trim() || "مشاهد", body: replyBody.trim(), parentId: c.id });
                          }}
                          disabled={addReplyMut.isPending}
                          className="bg-[#FFD015] hover:bg-[#e6bb12] text-[#0f1130] font-black rounded-lg"
                        >
                          إرسال الرد
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setReplyingTo(null)} className="text-gray-500">
                          إلغاء
                        </Button>
                      </div>
                    </div>
                  )}
                  {/* Nested replies */}
                  {c.replies && c.replies.length > 0 && (
                    <div className="mt-3 space-y-3 pr-4 border-r-2 border-[#FFD015]/30">
                      {c.replies.map((r) => (
                        <div key={r.id} className="bg-gray-50 rounded-xl p-3">
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-xs font-bold text-[#222590]">{r.authorName}</p>
                            <span className="text-[10px] text-gray-400">
                              {new Date(r.createdAt).toLocaleDateString("ar-IQ", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>
                          <p className="text-xs text-gray-700 leading-relaxed mb-2">{r.body}</p>
                          <button
                            onClick={() => likeMut.mutate({ id: r.id })}
                            className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-[#222590] transition-colors"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            <span>{r.likeCount}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {rootComments.length === 0 && !commentsData && (
              <p className="text-sm text-gray-400 text-center py-6">جاري تحميل التعليقات...</p>
            )}
            {rootComments.length === 0 && commentsData && (
              <p className="text-sm text-gray-400 text-center py-6">لا توجد تعليقات بعد — كن أول من يعلّق!</p>
            )}
          </div>
        </div>

        {/* Share */}
        <div className="mt-10 pt-6 border-t border-gray-100">
          <p className="text-xs font-bold text-gray-500 mb-3">مشاركة الخبر</p>
          <div className="flex items-center gap-3">
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-11 h-11 rounded-xl bg-[#1877F2] text-white flex items-center justify-center hover:scale-105 transition-transform"
              title="فيسبوك"
            >
              <Facebook className="w-4 h-4" />
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-11 h-11 rounded-xl bg-black text-white flex items-center justify-center hover:scale-105 transition-transform"
              title="X (تويتر)"
            >
              <Twitter className="w-4 h-4" />
            </a>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(title + " " + shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-11 h-11 rounded-xl bg-[#25D366] text-white flex items-center justify-center hover:scale-105 transition-transform"
              title="واتساب"
            >
              <Link2 className="w-4 h-4" />
            </a>
            <button
              onClick={copyLink}
              className="w-11 h-11 rounded-xl bg-[#222590] text-white flex items-center justify-center hover:scale-105 transition-transform"
              title="نسخ الرابط"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
        </div>
      </motion.article>

      {/* Footer */}
      <footer className="bg-[#222590] py-6 mt-12">
        <div className="container text-center">
          <p className="text-xs text-white/60">© {new Date().getFullYear()} قناة سي بلس الفضائية — جميع الحقوق محفوظة</p>
        </div>
      </footer>
    </div>
  );
}
