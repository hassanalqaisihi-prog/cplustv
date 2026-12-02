import MobileNavMenu from "@/components/MobileNavMenu";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowRight, CalendarDays, Clock3, Play, Star, Tv } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { getFeaturedEpisodeId, getLatestEpisode } from "@/lib/programs";
import { getContinueWatchingForProgram, saveContinueWatching, type ContinueWatchingEntry } from "@/lib/continueWatching";

export default function ProgramDetail() {
  const { id } = useParams<{ id: string }>();
  const programId = Number(id);
  const { data, isLoading } = trpc.content.programs.useQuery();
  const recordView = trpc.content.recordView.useMutation();
  const recordSiteEvent = trpc.analytics.record.useMutation();
  const [playingEpisodeId, setPlayingEpisodeId] = useState<string | null>(null);
  const [continueWatching, setContinueWatching] = useState<ContinueWatchingEntry | null>(null);
  const program = useMemo(() => (data?.programs ?? []).find((entry) => Number(entry.id) === programId), [data, programId]);
  const episodes = useMemo(() => program ? (data?.episodesByProgram?.[String(program.id)] ?? []) : [], [data, program]);
  const seasons = useMemo(() => program ? (data?.seasonsByProgram?.[String(program.id)] ?? []) : [], [data, program]);
  const latestEpisode = useMemo(() => getLatestEpisode(episodes), [episodes]);
  const playingEpisode = episodes.find((episode) => String(episode.id) === playingEpisodeId);

  useEffect(() => {
    if (!program) return;
    const description = program.description || `تابع حلقات برنامج ${program.title} من قناة سي بلس الفضائية.`;
    document.title = `${program.title} | برامج CPlus TV`;
    const meta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (meta) meta.content = description.slice(0, 200);
    const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (canonical) canonical.href = window.location.href;
  }, [program]);

  useEffect(() => {
    if (!program || Number.isNaN(programId)) return;
    recordSiteEvent.mutate({ eventType: "open_program" });
    // Each routed program page records one aggregate opening event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programId]);

  useEffect(() => {
    if (!program || playingEpisodeId || episodes.length === 0) return;
    setPlayingEpisodeId(getFeaturedEpisodeId(program.recommendedEpisodeId, episodes) ?? null);
  }, [episodes, playingEpisodeId, program]);

  useEffect(() => {
    if (!program || episodes.length === 0) return;
    const saved = getContinueWatchingForProgram(Number(program.id));
    setContinueWatching(saved && episodes.some(episode => String(episode.id) === saved.episodeId) ? saved : null);
  }, [episodes, program]);

  const playEpisode = (episodeId: string) => {
    setPlayingEpisodeId(episodeId);
    const numericId = Number(episodeId);
    if (Number.isFinite(numericId)) recordView.mutate({ episodeId: numericId });
    const selectedEpisode = episodes.find(episode => String(episode.id) === episodeId);
    if (program && selectedEpisode) {
      const saved = {
        programId: Number(program.id),
        programTitle: program.title,
        episodeId,
        episodeTitle: selectedEpisode.title,
        updatedAt: Date.now(),
      } satisfies ContinueWatchingEntry;
      saveContinueWatching(saved);
      setContinueWatching(saved);
    }
    window.setTimeout(() => document.getElementById("program-player")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  };

  if (isLoading) return <main dir="rtl" className="min-h-screen bg-[#090b2b] p-8"><div className="container h-96 animate-pulse rounded-3xl bg-white/5" /></main>;
  if (!program) return <main dir="rtl" className="min-h-screen bg-[#090b2b] px-4 py-24 text-center text-white"><Tv className="mx-auto h-12 w-12 text-[#FFD015]" /><h1 className="mt-4 text-2xl font-black">البرنامج غير موجود</h1><Link href="/programs" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-[#FFD015] px-4 font-black text-[#171a61]">العودة إلى أرشيف البرامج</Link></main>;

  return (
    <main dir="rtl" className="min-h-screen bg-[#090b2b] font-[Cairo] text-white">
      <header className="border-b border-white/10 bg-[#12164a]/95 backdrop-blur-xl"><div className="container flex min-h-20 items-center justify-between gap-4"><Link href="/programs" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-bold transition hover:border-[#FFD015] hover:text-[#FFD015]"><ArrowRight className="h-4 w-4" />أرشيف البرامج</Link><span className="flex items-center gap-2 text-sm font-black text-white"><Tv className="h-5 w-5 text-[#FFD015]" />CPlus TV</span>
            <MobileNavMenu /></div></header>
      <section className="border-b border-[#FFD015]/20 bg-[radial-gradient(circle_at_top_right,_rgba(34,37,144,0.8),_transparent_50%)]"><div className="container grid gap-8 py-10 lg:grid-cols-[1.15fr_.85fr] lg:items-center lg:py-16"><div><span className="inline-flex items-center gap-2 rounded-full border border-[#FFD015]/35 bg-[#FFD015]/10 px-3 py-1 text-xs font-black text-[#FFD015]"><Tv className="h-3.5 w-3.5" />برنامج قناة سي بلس</span><h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">{program.title}</h1><p className="mt-4 max-w-2xl leading-8 text-white/70">{program.description || "صفحة البرنامج تضم الحلقات المنشورة، الحلقة الموصى بها، وأحدث ما عُرض على قناة سي بلس الفضائية."}</p><div className="mt-6 flex flex-wrap gap-3 text-xs text-white/70"><span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"><Play className="h-4 w-4 text-[#FFD015]" />{episodes.length} حلقة متاحة</span><span className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"><CalendarDays className="h-4 w-4 text-[#FFD015]" />{seasons.filter((season) => season.id !== null).length || 1} موسم</span></div></div><div className="overflow-hidden rounded-3xl border border-white/10 bg-[#111548] shadow-2xl shadow-black/20">{program.imageUrl ? <img src={program.imageUrl} alt={program.title} className="aspect-video w-full object-cover" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/media/logo_60536596.webp"; }} /> : <div className="flex aspect-video items-center justify-center bg-gradient-to-br from-[#222590] to-[#101333]"><Tv className="h-16 w-16 text-[#FFD015]/70" /></div>}</div></div></section>
      <section className="container py-10 sm:py-14">
        {continueWatching && String(continueWatching.episodeId) !== playingEpisodeId && (
          <button type="button" onClick={() => playEpisode(continueWatching.episodeId)} className="mb-5 flex w-full items-center justify-between gap-4 rounded-2xl border border-sky-300/30 bg-sky-400/10 p-4 text-right transition hover:border-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
            <span className="min-w-0"><span className="inline-flex items-center gap-1 text-xs font-black text-sky-100"><Clock3 className="h-3.5 w-3.5" />استكمل المشاهدة</span><span className="mt-1 block truncate font-black text-white">{continueWatching.episodeTitle}</span><span className="mt-1 block text-xs text-white/60">آخر حلقة فتحتها في {continueWatching.programTitle}</span></span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-100 px-3 py-2 text-xs font-black text-[#171a61]"><Play className="h-3.5 w-3.5" />استكمل</span>
          </button>
        )}
        {latestEpisode && (
          <button type="button" onClick={() => playEpisode(String(latestEpisode.id))} className="mb-8 flex w-full items-center justify-between gap-4 rounded-2xl border border-[#FFD015]/30 bg-[#FFD015]/10 p-4 text-right transition hover:border-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
            <span className="min-w-0"><span className="inline-flex items-center gap-1 text-xs font-black text-[#FFD015]"><Clock3 className="h-3.5 w-3.5" />آخر حلقة منشورة</span><span className="mt-1 block truncate font-black text-white">{latestEpisode.title}</span></span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#FFD015] px-3 py-2 text-xs font-black text-[#171a61]"><Play className="h-3.5 w-3.5" />مشاهدة</span>
          </button>
        )}
        <div className="mb-6 flex items-end justify-between gap-4"><div><p className="text-xs font-black text-[#FFD015]">الحلقات والمواسم</p><h2 className="mt-1 text-2xl font-black">الحلقات</h2></div><p className="text-xs text-white/55">اختر حلقة لمشاهدتها داخل الموقع</p></div>{playingEpisode && <div id="program-player" className="mb-8 overflow-hidden rounded-3xl border border-white/10 bg-[#111548]"><div className="aspect-video bg-black"><iframe className="h-full w-full" src={`https://www.youtube.com/embed/${playingEpisode.youtubeId}?autoplay=1`} title={playingEpisode.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div><div className="p-5"><div className="flex flex-wrap items-center gap-2"><span className="rounded-lg bg-[#FFD015] px-2 py-1 text-xs font-black text-[#171a61]">تشاهد الآن</span><h3 className="font-black">{playingEpisode.title}</h3></div>{playingEpisode.description && <p className="mt-2 text-sm leading-7 text-white/70">{playingEpisode.description}</p>}</div></div>}<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{episodes.length === 0 ? <div className="col-span-full rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center text-white/65">لا توجد حلقات منشورة لهذا البرنامج بعد.</div> : episodes.map((episode, index) => { const isRecommended = Number(program.recommendedEpisodeId) === Number(episode.id); const isLatest = Number(latestEpisode?.id) === Number(episode.id); const isPlaying = String(episode.id) === playingEpisodeId; return <button key={episode.id} type="button" onClick={() => playEpisode(String(episode.id))} className={`group overflow-hidden rounded-2xl border text-right transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${isPlaying ? "border-[#FFD015] bg-[#171a61]" : "border-white/10 bg-white/[0.04] hover:border-[#FFD015]/45"}`}><div className="relative aspect-video bg-[#111548]">{episode.youtubeId ? <img src={`https://i.ytimg.com/vi/${episode.youtubeId}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/media/logo_60536596.webp"; }} /> : <Tv className="absolute inset-0 m-auto h-10 w-10 text-[#FFD015]/70" />}<span className="absolute right-3 top-3 rounded-lg bg-black/70 px-2 py-1 text-[11px] font-black">الحلقة {index + 1}</span>{isRecommended && <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-lg bg-[#FFD015] px-2 py-1 text-[11px] font-black text-[#171a61]"><Star className="h-3 w-3" />موصى بها</span>}{isLatest && <span className="absolute bottom-3 left-3 rounded-lg bg-[#222590] px-2 py-1 text-[11px] font-black text-white">الأحدث</span>}<span className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-[#222590] shadow-lg"><Play className="h-5 w-5" /></span></div><div className="p-4"><h3 className="line-clamp-2 font-black">{episode.title}</h3><div className="mt-3 flex items-center gap-1 text-[11px] text-white/55"><Clock3 className="h-3.5 w-3.5 text-[#FFD015]" />{new Date(episode.createdAt).toLocaleDateString("ar-IQ", { month: "long", day: "numeric", year: "numeric" })}</div></div></button>; })}</div></section>
      {seasons.length > 0 && (
        <section className="container border-t border-white/10 py-10 sm:py-14">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-black text-[#FFD015]">دليل البرنامج</p>
              <h2 className="mt-1 text-2xl font-black">المواسم والحلقات</h2>
            </div>
            <p className="text-xs text-white/55">اختر موسماً للانتقال إلى أول حلقة فيه</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {seasons.map((season) => {
              const firstEpisode = season.episodes[0];
              return (
                <button
                  key={season.id ?? "legacy"}
                  type="button"
                  disabled={!firstEpisode}
                  onClick={() => firstEpisode && playEpisode(String(firstEpisode.id))}
                  className="group rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-right transition hover:border-[#FFD015]/50 hover:bg-[#FFD015]/5 disabled:cursor-default disabled:hover:border-white/10"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex rounded-lg bg-[#FFD015]/10 px-2.5 py-1 text-xs font-black text-[#FFD015]">{season.title}</span>
                    <span className="text-xs text-white/55">{season.episodes.length} حلقة</span>
                  </div>
                  <p className="mt-4 line-clamp-1 text-sm font-bold text-white group-hover:text-[#FFD015]">{firstEpisode?.title || "لا توجد حلقات في هذا الموسم بعد"}</p>
                  {firstEpisode && <span className="mt-3 inline-flex items-center gap-1 text-xs text-white/55"><Play className="h-3.5 w-3.5 text-[#FFD015]" />مشاهدة أول حلقة</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
