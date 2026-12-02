import MobileNavMenu from "@/components/MobileNavMenu";
/**
 * أرشيف الريلزات — صفحة مستقلة لتصفح جميع الريلزات مع تصفية حسب المنصة
 * (يوتيوب / تيك توك / إنستغرام) وتشغيل المقاطع داخل الموقع.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Clapperboard, Filter, Music2, Play, Users, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { ReelPlayer } from "@/components/ReelPlayer";
import { ReelPlatformBadge } from "@/components/ReelPlatformBadge";
import { detectReelPlatform, reelPlatformLabel } from "@shared/reels";

const PLATFORMS: Array<{ key: "all" | "youtube" | "tiktok" | "instagram"; label: string }> = [
  { key: "all", label: "الكل" },
  { key: "youtube", label: "يوتيوب" },
  { key: "tiktok", label: "تيك توك" },
  { key: "instagram", label: "إنستغرام" },
];

export default function ReelsArchive() {
  const { data: reels = [], isLoading, isError } = trpc.content.reels.useQuery();
  const recordClick = trpc.content.recordReelClick.useMutation();
  const [selectedPlatform, setSelectedPlatform] = useState<"all" | "youtube" | "tiktok" | "instagram">("all");
  const [playingReelId, setPlayingReelId] = useState<number | null>(null);

  const filteredReels = useMemo(
    () => (selectedPlatform === "all" ? reels : reels.filter((r) => r.platform === selectedPlatform)),
    [reels, selectedPlatform],
  );

  const handleOpenReel = (reelId: number) => {
    setPlayingReelId(reelId);
    void recordClick.mutateAsync({ id: reelId });
  };

  // Record a click when the user opens a reel from this page (dedupe per visit)
  const countedIds = useMemo(() => new Set<number>(), []);
  const handlePlay = (reelId: number) => {
    if (!countedIds.has(reelId)) {
      countedIds.add(reelId);
      void recordClick.mutateAsync({ id: reelId });
    }
    setPlayingReelId(reelId);
  };

  useEffect(() => {
    document.title = "أرشيف الريلزات — قناة سي بلس الفضائية CPlus TV";
  }, []);

  return (
    <main dir="rtl" className="cplus-spatial min-h-screen bg-[#090b2b] font-[Cairo] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#12164a]/95 backdrop-blur-xl">
        <div className="container flex min-h-20 items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold text-white transition hover:border-[#FFD015]/70 hover:text-[#FFD015]">
            <ArrowRight className="h-4 w-4" />
            الرئيسية
          </Link>
<Link href="/lamma" className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-[#FFD015]/40 bg-[#FFD015]/10 px-4 py-2 text-sm font-black text-[#FFD015] shadow-[0_0_16px_#FFD01530] transition-all duration-200 hover:bg-[#FFD015]/25 hover:scale-[1.03]">
            <Users className="h-4 w-4" />
            لمة
          </Link>
          <div className="flex items-center gap-3 text-left">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 via-purple-500 to-indigo-600 shadow-lg shadow-purple-500/15">
              <Music2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-lg font-black">أرشيف الريلزات</p>
              <p className="text-xs text-white/60">قناة سي بلس الفضائية</p>
            </div>
          </div>
          <MobileNavMenu />
        </div>
      </header>

      <section className="border-b border-[#FFD015]/15 bg-[radial-gradient(circle_at_top_right,_rgba(34,37,144,0.75),_transparent_42%)] py-12 sm:py-16">
        <div className="container">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#FFD015]/35 bg-[#FFD015]/10 px-3 py-1 text-xs font-black text-[#FFD015]">
            <Clapperboard className="h-3.5 w-3.5" />
            مقاطع قصيرة
          </span>
          <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-5xl">أرشيف ريلزات قناة سي بلس</h1>
          <p className="mt-4 max-w-2xl text-sm leading-8 text-white/70 sm:text-base">
            تصفح كل المقاطع القصيرة المنشورة من القناة على يوتيوب وتيك توك وإنستغرام — يتم تشغيلها مباشرة داخل الموقع.
          </p>
        </div>
      </section>

      <section className="container py-10 sm:py-14">
        {playingReelId && (() => {
          const reel = filteredReels.find((r) => r.id === playingReelId) ?? reels.find((r) => r.id === playingReelId);
          if (!reel) return null;
          return (
            <div className="mb-10 flex justify-center">
              <div className="w-full max-w-sm md:max-w-md relative rounded-2xl overflow-hidden bg-black/60 border border-[#FFD015]/30 p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-bold text-[#FFD015] truncate">{reel.title}</span>
                  <button
                    onClick={() => setPlayingReelId(null)}
                    className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors shrink-0"
                  >
                    <X className="w-4 h-4 text-white/60" />
                  </button>
                </div>
                <div className="aspect-[9/16] rounded-xl overflow-hidden bg-black">
                  <ReelPlayer url={reel.url} platform={reel.platform} />
                </div>
              </div>
            </div>
          );
        })()}

        <div className="mb-8 rounded-3xl border border-white/10 bg-[#101333] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-black text-white"><Filter className="h-4 w-4 text-[#FFD015]" /> تصفية حسب المنصة</p>
            {selectedPlatform !== "all" && (
              <button type="button" onClick={() => setSelectedPlatform("all")} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-[#FFD015] transition hover:bg-[#FFD015]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
                <X className="h-4 w-4" />مسح التصفية
              </button>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {PLATFORMS.map((platform) => (
              <button
                key={platform.key}
                type="button"
                onClick={() => setSelectedPlatform(platform.key)}
                aria-pressed={selectedPlatform === platform.key}
                className={`min-h-11 rounded-xl border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${
                  selectedPlatform === platform.key
                    ? "border-[#FFD015] bg-[#FFD015] text-[#171a61]"
                    : "border-white/10 bg-white/[0.03] text-white/75 hover:border-[#FFD015]/45 hover:text-[#FFD015]"
                }`}
              >
                {platform.label}
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs text-white/50">{filteredReels.length} {filteredReels.length === 1 ? "مقطع" : "مقطع"} معروض</p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-96 animate-pulse rounded-3xl border border-white/10 bg-white/5" />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-3xl border border-red-300/25 bg-red-400/10 px-6 py-10 text-center text-red-100">تعذر تحميل الريلزات الآن. يرجى المحاولة لاحقًا.</div>
        ) : reels.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/5 px-6 py-16 text-center">
            <Music2 className="mx-auto h-10 w-10 text-[#FFD015]" />
            <h2 className="mt-4 text-xl font-black">لا توجد ريلزات منشورة بعد</h2>
            <p className="mt-2 text-sm text-white/60">ستظهر المقاطع القصيرة هنا فور نشرها من لوحة التحكم.</p>
          </div>
        ) : filteredReels.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center">
            <Filter className="mx-auto h-9 w-9 text-[#FFD015]" />
            <h2 className="mt-4 text-xl font-black">لا توجد ريلزات على هذه المنصة</h2>
            <p className="mt-2 text-sm text-white/60">جرّب منصة أخرى للاطلاع على مقاطع القناة.</p>
            <button type="button" onClick={() => setSelectedPlatform("all")} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#FFD015] px-4 text-sm font-black text-[#171a61] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              عرض كل الريلزات
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredReels.map((reel, index) => (
              <div
                key={reel.id}
                onClick={() => handlePlay(reel.id)}
                onMouseMove={(event) => {
                  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  const px = (event.clientX - rect.left) / rect.width;
                  const py = (event.clientY - rect.top) / rect.height;
                  event.currentTarget.style.transform = `perspective(900px) rotateX(${(py - 0.5) * -12}deg) rotateY(${(px - 0.5) * 12}deg) translateY(-6px)`;
                  event.currentTarget.style.transformStyle = "preserve-3d";
                  event.currentTarget.style.setProperty("--reel-text-z", "translateZ(16px)");
                }}
                onMouseLeave={(event) => {
                  event.currentTarget.style.transform = "";
                  event.currentTarget.style.transformStyle = "";
                  event.currentTarget.style.removeProperty("--reel-text-z");
                }}
                className={`cursor-pointer group relative bg-[#12164a] rounded-xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-1 ${
                  playingReelId === reel.id ? "ring-2 ring-[#FFD015]" : "border border-white/10"
                }`}
              >
                <div className="relative aspect-[9/16] bg-black">
                  <ReelPlayer url={reel.url} platform={reel.platform ?? detectReelPlatform(reel.url)} />
                  <div className={`absolute inset-0 flex items-center justify-center bg-black/30 transition-colors duration-300 ${playingReelId === reel.id ? "bg-black/60" : "group-hover:bg-black/10"}`}>
                    <div className={`w-12 h-12 rounded-full bg-[#FFD015] text-[#222590] flex items-center justify-center shadow-lg transition-transform duration-300 ${playingReelId === reel.id ? "opacity-100" : "opacity-90 group-hover:scale-110"}`}>
                      {playingReelId === reel.id ? <Clapperboard className="w-5 h-5" /> : <Play className="w-5 h-5 mr-[-2px]" />}
                    </div>
                  </div>
                  <ReelPlatformBadge url={reel.url} platform={reel.platform} />
                  <div className="absolute top-2 right-2 bg-black/70 text-white text-[10px] font-bold px-2 py-1 rounded-full backdrop-blur-sm">
                    {reelPlatformLabel(reel.platform)}
                  </div>
                </div>
                {/* النصوص تبرز ثلاثي الأبعاد فوق سطح البطاقة عند التمرير */}
                <div className="p-3" style={{ transformStyle: "preserve-3d" }}>
                  <p className="text-sm font-bold line-clamp-2 transition-transform duration-300" style={{ transform: "var(--reel-text-z, none)" }}>{reel.title}</p>
                  <p className="text-[10px] text-white/40 mt-1 transition-transform duration-300" style={{ transform: "var(--reel-text-z, none)" }}>{new Date(reel.createdAt).toLocaleDateString("ar-IQ")}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
