import MobileNavMenu from "@/components/MobileNavMenu";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  ListVideo,
  Play,
  PlayCircle,
  Radio,
  Tv,
  Users,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  formatSameDayRemaining,
  getCurrentScheduleIndex,
  getDayIndex,
  getNextSameDayScheduleIndex,
  minutesFromTime,
} from "@/lib/programSchedule";

export default function TodayOnCPlus() {
  const { data, isLoading } = trpc.content.programs.useQuery(undefined, { refetchInterval: 30_000 });
  const { data: settings } = trpc.content.settings.useQuery();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const todayName = now.toLocaleDateString("ar-IQ", { weekday: "long" });
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayEntries = useMemo(() => {
    const today = now.getDay();
    const programs = data?.programs ?? [];
    const episodesByProgram = data?.episodesByProgram ?? {};

    return programs
      .flatMap((program) => (episodesByProgram[String(program.id)] ?? []).map((episode) => ({ program, episode })))
      .filter(({ episode }) => getDayIndex(episode.broadcastDay ?? null) === today && minutesFromTime(episode.broadcastTime ?? null) !== null)
      .sort((a, b) => (minutesFromTime(a.episode.broadcastTime ?? null) ?? 0) - (minutesFromTime(b.episode.broadcastTime ?? null) ?? 0));
  }, [data, now]);

  const scheduleEpisodes = useMemo(() => todayEntries.map(({ episode }) => episode), [todayEntries]);
  const currentIndex = getCurrentScheduleIndex(scheduleEpisodes, currentMinutes);
  const nextIndex = getNextSameDayScheduleIndex(scheduleEpisodes, currentMinutes);
  const currentEntry = currentIndex >= 0 ? todayEntries[currentIndex] : undefined;
  const nextEntry = nextIndex >= 0 ? todayEntries[nextIndex] : undefined;

  const replayEntries = useMemo(() => {
    const programs = data?.programs ?? [];
    const episodesByProgram = data?.episodesByProgram ?? {};
    return programs
      .flatMap((program) => (episodesByProgram[String(program.id)] ?? []).map((episode) => ({ program, episode })))
      .filter(({ episode }) => Boolean(episode.youtubeUrl || episode.youtubeId))
      .sort((a, b) => new Date(b.episode.createdAt).getTime() - new Date(a.episode.createdAt).getTime())
      .slice(0, 6);
  }, [data]);

  const liveUrl = settings?.liveUrl?.trim();
  const isLive = Boolean(settings?.isLive && liveUrl);

  return (
    <div dir="rtl" className="cplus-spatial min-h-screen bg-[#07091c] font-[Cairo] text-white">
      <header className="border-b border-white/10 bg-[#10133b]/90 backdrop-blur-xl">
        <div className="container flex min-h-20 items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-bold text-white transition hover:border-[#FFD015]/60 hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              الرئيسية
            </Link>
            <Link to="/lamma" className="hidden min-h-11 items-center gap-2 rounded-xl border border-[#FFD015]/40 bg-[#FFD015]/10 px-4 text-sm font-black text-[#FFD015] shadow-[0_0_16px_#FFD01530] transition-all duration-200 hover:scale-[1.03] hover:bg-[#FFD015]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] sm:inline-flex">
              <Users className="h-4 w-4" aria-hidden="true" />
              لمة
            </Link>
          </div>
          <div className="text-left sm:text-center">
            <p className="text-xs font-bold tracking-[0.16em] text-[#FFD015]">CPLUS TV</p>
            <h1 className="text-lg font-black sm:text-xl">الآن على CPlus</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/programs" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#FFD015] px-4 text-sm font-black text-[#171a61] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              البرامج
              <Tv className="h-4 w-4" aria-hidden="true" />
            </Link>
            <MobileNavMenu />
          </div>
        </div>
      </header>

      <main className="container py-8 sm:py-12">
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className="overflow-hidden rounded-3xl border border-[#FFD015]/25 bg-[radial-gradient(circle_at_80%_0%,rgba(255,208,21,0.2),transparent_34%),linear-gradient(135deg,#23276f,#10133b_58%,#080a24)] p-6 shadow-2xl shadow-black/25 sm:p-9">
          <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-bold text-[#FFD015]"><CalendarDays className="h-4 w-4" aria-hidden="true" /> {todayName}</p>
              <h2 className="max-w-2xl text-3xl font-black leading-tight sm:text-4xl">دليلك اليومي لما يُعرض على قناة CPlus</h2>
              <p className="mt-3 max-w-xl leading-7 text-white/70">اعرف البرنامج الذي بدأ اليوم، الموعد القادم، واستعرض جدول القناة وروابط إعادة الحلقات المنشورة.</p>
            </div>
            <div className={`inline-flex min-h-11 items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-black lg:self-auto ${isLive ? "border-red-300/40 bg-red-500/15 text-red-100" : "border-white/15 bg-white/5 text-white/70"}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${isLive ? "animate-pulse bg-red-400" : "bg-white/40"}`} aria-hidden="true" />
              {isLive ? "البث مباشر الآن" : "لا يوجد بث مباشر حاليًا"}
            </div>
          </div>
          {isLive && (
            <a href={liveUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#FFD015] px-5 text-sm font-black text-[#171a61] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              شاهد البث المباشر
              <PlayCircle className="h-5 w-5" aria-hidden="true" />
            </a>
          )}
        </motion.section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-red-300/20 bg-[linear-gradient(145deg,rgba(145,26,54,0.42),rgba(16,19,51,0.98)_58%)] p-5 shadow-xl shadow-black/10 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-400/15 text-red-200"><Radio className="h-5 w-5" aria-hidden="true" /></span>
                <div><p className="text-xs font-bold text-red-200">على الهواء حسب الجدول</p><h2 className="text-xl font-black">البرنامج الحالي</h2></div>
              </div>
              {currentEntry && <span className="rounded-full border border-red-200/25 bg-red-400/10 px-3 py-1 text-xs font-black text-red-100">{nextEntry ? "جاري الآن" : "آخر موعد اليوم"}</span>}
            </div>
            {currentEntry ? (
              <div className="mt-5 rounded-2xl border border-white/10 bg-black/15 p-4">
                <p className="text-2xl font-black text-white">{currentEntry.program.title}</p>
                <p className="mt-2 leading-7 text-white/65">{currentEntry.episode.title}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-white/65"><span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#FFD015]" aria-hidden="true" />بدأ {currentEntry.episode.broadcastTime}</span></div>
                <Link to={`/programs/${currentEntry.program.id}`} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-black text-[#171a61] transition hover:bg-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"><Play className="h-4 w-4" aria-hidden="true" />صفحة البرنامج</Link>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-5 text-sm leading-7 text-white/60">لم يبدأ موعد مجدول بعد. سيظهر هنا آخر برنامج بدأ اليوم بعد وصول وقته.</div>
            )}
          </div>

          <aside className="rounded-3xl border border-[#FFD015]/25 bg-[#101333] p-5 shadow-xl shadow-black/10 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFD015]/15 text-[#FFD015]"><Bell className="h-5 w-5" aria-hidden="true" /></span><div><p className="text-xs font-bold text-[#FFD015]">الخطوة التالية في جدول اليوم</p><h2 className="text-xl font-black">البرنامج التالي</h2></div></div>
              <ArrowLeft className="hidden h-5 w-5 text-[#FFD015] sm:block" aria-hidden="true" />
            </div>
            {nextEntry ? (
              <div className="mt-5 rounded-2xl border border-[#FFD015]/25 bg-[#FFD015]/[0.06] p-4">
                <p className="text-sm font-bold text-[#FFD015]">بعد {formatSameDayRemaining(minutesFromTime(nextEntry.episode.broadcastTime ?? null) ?? currentMinutes, currentMinutes)}</p>
                <p className="mt-2 text-2xl font-black">{nextEntry.program.title}</p>
                <p className="mt-2 leading-7 text-white/65">{nextEntry.episode.title}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-white/65"><span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#FFD015]" aria-hidden="true" />{nextEntry.episode.broadcastTime}</span><Link to={`/programs/${nextEntry.program.id}`} className="inline-flex items-center gap-1 font-black text-[#FFD015] hover:underline"><span>التفاصيل</span><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /></Link></div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl bg-white/[0.04] p-5 text-sm leading-7 text-white/60">لا توجد حلقة لاحقة مجدولة اليوم. راجع أرشيف البرامج للمواعيد المنشورة في الأيام القادمة.</div>
            )}
            <div className="mt-5 border-t border-white/10 pt-5"><Link to="/live" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-black text-white transition hover:border-[#FFD015]/60 hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"><Radio className="h-4 w-4" aria-hidden="true" />انتقل إلى البث المباشر</Link></div>
          </aside>
        </section>

        <section className="mt-8 rounded-3xl border border-white/10 bg-[#101333] p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#222590] text-[#FFD015]"><ListVideo className="h-5 w-5" aria-hidden="true" /></span><div><p className="text-xs font-black text-[#FFD015]">مواعيد القناة</p><h2 className="mt-1 text-2xl font-black">جدول اليوم</h2></div></div>
            <p className="text-sm text-white/55">المواعيد حسب توقيت جهازك المحلي</p>
          </div>
          {isLoading ? (
            <div className="space-y-3" aria-label="جارٍ تحميل المواعيد"><div className="h-20 animate-pulse rounded-2xl bg-white/5" /><div className="h-20 animate-pulse rounded-2xl bg-white/5" /></div>
          ) : todayEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-10 text-center"><CalendarDays className="mx-auto mb-3 h-8 w-8 text-[#FFD015]" aria-hidden="true" /><p className="font-bold">لا توجد مواعيد برامج منشورة لهذا اليوم بعد.</p><p className="mt-2 text-sm text-white/55">يمكن للإدارة إضافة موعد البث من صفحة الحلقات في لوحة التحكم.</p></div>
          ) : (
            <ol className="grid gap-3 lg:grid-cols-2">
              {todayEntries.map(({ program, episode }, index) => {
                const broadcastMinutes = minutesFromTime(episode.broadcastTime ?? null) ?? 0;
                const isCurrent = index === currentIndex;
                const isUpcoming = broadcastMinutes > currentMinutes;
                return (
                  <li key={episode.id} className={`group relative grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl border p-4 transition ${isCurrent ? "border-red-300/40 bg-red-500/[0.10]" : isUpcoming ? "border-[#FFD015]/30 bg-[#FFD015]/[0.06]" : "border-white/10 bg-white/[0.025] opacity-75"}`}>
                    <span className={`flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-sm font-black ${isCurrent ? "bg-red-400 text-[#30101d]" : isUpcoming ? "bg-[#FFD015] text-[#171a61]" : "bg-white/10 text-white/65"}`}>{episode.broadcastTime}</span>
                    <div className="min-w-0"><p className="truncate font-black">{program.title}</p><p className="mt-1 truncate text-sm text-white/60">{episode.title}</p></div>
                    <Link to={`/programs/${program.id}`} className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-bold text-[#FFD015] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">الحلقات</Link>
                    {isCurrent && <span className="col-span-3 -mt-1 inline-flex items-center gap-1 text-xs font-bold text-red-200"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />البرنامج الحالي حسب الجدول</span>}
                    {!isCurrent && index === nextIndex && <span className="col-span-3 -mt-1 text-xs font-bold text-[#FFD015]">الموعد القادم</span>}
                  </li>
                );
              })}
            </ol>
          )}
          <Link to="/programs" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-black text-white transition hover:border-[#FFD015]/60 hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"><CalendarDays className="h-4 w-4" aria-hidden="true" />عرض أرشيف البرامج والمواعيد</Link>
        </section>

        <section className="mt-8 rounded-3xl border border-white/10 bg-[#101333] p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFD015] text-[#171a61]"><PlayCircle className="h-5 w-5" aria-hidden="true" /></span><div><p className="text-xs font-black text-[#FFD015]">شاهد في الوقت المناسب لك</p><h2 className="mt-1 text-2xl font-black">روابط الإعادة</h2></div></div><Link to="/programs" className="inline-flex min-h-11 items-center gap-2 text-sm font-black text-[#FFD015] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]">كل البرامج<ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link></div>
          {replayEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-10 text-center"><PlayCircle className="mx-auto mb-3 h-8 w-8 text-[#FFD015]" aria-hidden="true" /><p className="font-bold">لا توجد حلقات بإعادة مشاهدة منشورة بعد.</p><p className="mt-2 text-sm text-white/55">ستظهر هنا الحلقات التي تحتوي على رابط YouTube أو رابط إعادة صالح.</p></div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {replayEntries.map(({ program, episode }) => {
                const replayUrl = episode.youtubeUrl || (episode.youtubeId ? `https://www.youtube.com/watch?v=${episode.youtubeId}` : null);
                return (
                  <article key={`${program.id}-${episode.id}`} className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition hover:-translate-y-0.5 hover:border-[#FFD015]/50">
                    <div className="relative aspect-video bg-[#111548]">{episode.youtubeId ? <img src={`https://i.ytimg.com/vi/${episode.youtubeId}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/media/logo_60536596.webp"; }} /> : <div className="flex h-full items-center justify-center"><Tv className="h-10 w-10 text-[#FFD015]/70" aria-hidden="true" /></div>}<span className="absolute right-3 top-3 rounded-lg bg-black/70 px-2 py-1 text-[11px] font-black">إعادة</span><span className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-[#222590] shadow-lg"><Play className="h-5 w-5" aria-hidden="true" /></span></div>
                    <div className="p-4"><p className="text-xs font-bold text-[#FFD015]">{program.title}</p><h3 className="mt-2 line-clamp-2 font-black">{episode.title}</h3><div className="mt-4 flex flex-wrap gap-2"><Link to={`/programs/${program.id}`} className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-[#FFD015] px-3 text-xs font-black text-[#171a61] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"><Play className="h-3.5 w-3.5" aria-hidden="true" />داخل الموقع</Link>{replayUrl && <a href={replayUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/15 px-3 text-xs font-black text-white transition hover:border-[#FFD015]/60 hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />الرابط الأصلي</a>}</div></div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
