import MobileNavMenu from "@/components/MobileNavMenu";
/**
 * CPlus TV - أرشيف البرامج
 * صفحة مخصصة لتصفح جميع البرامج وحلقاتها السابقة
 * Broadcast Authority Design: Blue #222590, Gold #FFD015, Cairo font, RTL
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Tv,
  Play,
  ChevronLeft,
  Star,
  Clock,
  CalendarDays,
  ArrowRight,
  Home as HomeIcon,
  Users,
  Bell,
  Check,
  Share2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";

const DAY_ARABIC_TO_NUMBER: Record<string, number> = {
  الأحد: 0,
  الاثنين: 1,
  الثلاثاء: 2,
  الأربعاء: 3,
  الخميس: 4,
  الجمعة: 5,
  السبت: 6,
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const DAY_NUMBER_TO_ARABIC: string[] = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

function normalizeDay(day: string): string {
  const d = day.trim().toLowerCase();
  const num = DAY_ARABIC_TO_NUMBER[d];
  return DAY_NUMBER_TO_ARABIC[num % 7] ?? day.trim();
}

function parseHhmm(time: string): { h: number; m: number } | null {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { h, m };
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

// Weekly schedule rows: (day, program title, episode title, broadcastTime, targetDate)
function buildWeeklySchedule(
  progs: {
    id: string;
    title: string;
    episodes: {
      id: string;
      title: string;
      broadcastDay: string | null;
      broadcastTime: string | null;
    }[];
  }[],
): {
  day: string;
  dayIndex: number;
  program: string;
  episode: string;
  time: string;
  targetDate: Date;
  isPast: boolean;
}[] {
  const rows: ReturnType<typeof buildWeeklySchedule> = [];
  const now = new Date();
  const currentDayIdx = now.getDay();
  for (const p of progs) {
    for (const e of p.episodes) {
      if (!e.broadcastDay || !e.broadcastTime) continue;
      const dayIdx = DAY_ARABIC_TO_NUMBER[normalizeDay(e.broadcastDay).toLowerCase()];
      if (Number.isNaN(dayIdx)) continue;
      const parsed = parseHhmm(e.broadcastTime);
      if (!parsed) continue;
      const diff = (dayIdx - currentDayIdx + 7) % 7;
      const target = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + diff,
        parsed.h,
        parsed.m,
      );
      if (diff === 0 && target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 7);
      }
      rows.push({
        day: DAY_NUMBER_TO_ARABIC[dayIdx],
        dayIndex: dayIdx,
        program: p.title,
        episode: e.title,
        time: e.broadcastTime,
        targetDate: target,
        isPast: target.getTime() <= now.getTime(),
      });
    }
  }
  return rows.sort((a, b) => a.targetDate.getTime() - b.targetDate.getTime());
}

function getRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return "الآن";
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `منذ ${days} يوم`;
  const months = Math.floor(days / 30);
  if (months < 12) return `منذ ${months} شهر`;
  return `منذ ${Math.floor(months / 12)} سنة`;
}

function extractYoutubeId(url: string): string | null {
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  return match?.[1] ?? null;
}

export default function ProgramsArchive() {
  const { data: programsData, isLoading, isError } = trpc.content.programs.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const episodeViewMutation = trpc.content.recordView.useMutation();
  const utils = trpc.useUtils();

  // Countdown to today's broadcasts (hh:mm format, local timezone)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const todayArabicDay = new Date()
    .toLocaleDateString("ar-IQ", { weekday: "long" })
    .trim();

  const [programs, setPrograms] = useState<
    {
      id: string;
      title: string;
      description: string;
      imageUrl: string;
      episodes: {
        id: string;
        youtubeUrl: string;
        youtubeId: string;
        title: string;
        description: string;
        broadcastDay: string | null;
        broadcastTime: string | null;
        createdAt: string;
      }[];
      recommendedEpisodeId: string | null;
    }[]
  >([]);
  const [selectedProgram, setSelectedProgram] = useState<string | null>(null);
  const [playingEpisodeId, setPlayingEpisodeId] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [scheduleReminders, setScheduleReminders] = useState<Set<string>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("cplus_schedule_reminders") ?? "[]");
      return new Set(Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : []);
    } catch {
      return new Set();
    }
  });
  const viewedEpisodes = useRef(new Set<string>());

  useEffect(() => {
    if (programsData) {
      setPrograms(
        (programsData.programs ?? []).map((p) => ({
          id: String(p.id),
          title: p.title,
          description: p.description ?? "",
          imageUrl: p.imageUrl ?? "",
          recommendedEpisodeId:
            p.recommendedEpisodeId != null ? String(p.recommendedEpisodeId) : null,
          episodes: (programsData.episodesByProgram?.[String(p.id)] ?? []).map(
            (e) => ({
              id: String(e.id),
              youtubeUrl: e.youtubeUrl,
              youtubeId: e.youtubeId,
              title: e.title,
              description: e.description ?? "",
              broadcastDay: e.broadcastDay ?? null,
              broadcastTime: e.broadcastTime ?? null,
              createdAt: e.createdAt.toISOString(),
            }),
          ),
        })),
      );
    }
  }, [programsData]);

  const todayBroadcasts = programs
    .flatMap((p) =>
      p.episodes
        .filter(
          (e) =>
            e.broadcastDay &&
            e.broadcastTime &&
            normalizeDay(e.broadcastDay) === normalizeDay(todayArabicDay),
        )
        .map((e) => ({ program: p, episode: e })),
    )
    .sort((a, b) => (a.episode.broadcastTime ?? "").localeCompare(b.episode.broadcastTime ?? ""));

  const upcomingBroadcasts = todayBroadcasts.filter((b) => {
    const parsed = parseHhmm(b.episode.broadcastTime ?? "");
    if (!parsed) return true;
    const n = now;
    return new Date(n).getHours() < parsed.h || (new Date(n).getHours() === parsed.h && new Date(n).getMinutes() < parsed.m);
  });

  const weeklyRows = buildWeeklySchedule(
    programs.map((p) => ({
      id: p.id,
      title: p.title,
      episodes: p.episodes.map((e) => ({
        id: e.id,
        title: e.title,
        broadcastDay: e.broadcastDay,
        broadcastTime: e.broadcastTime,
      })),
    })),
  );

  const playEpisode = (programId: string, episodeId: string) => {
    setSelectedProgram(programId);
    setPlayingEpisodeId(episodeId);
    const numId = Number(episodeId);
    if (
      Number.isFinite(numId) &&
      numId > 0 &&
      !viewedEpisodes.current.has(episodeId)
    ) {
      viewedEpisodes.current.add(episodeId);
      episodeViewMutation.mutate({ episodeId: numId });
    }
    const el = document.getElementById("archive-player");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const shareWeeklySchedule = async () => {
    const shareUrl = `${window.location.origin}/programs#weekly-schedule`;
    const shareData = { title: "جدول برامج CPlus TV", text: "اطّلع على جدول برامج CPlus TV الأسبوعي.", url: shareUrl };
    try {
      if (navigator.share) await navigator.share(shareData);
      else {
        await navigator.clipboard.writeText(shareUrl);
        setScheduleNotice("تم نسخ رابط الجدول الأسبوعي.");
        window.setTimeout(() => setScheduleNotice(""), 2600);
      }
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") {
        setScheduleNotice("تعذر إتمام المشاركة الآن.");
        window.setTimeout(() => setScheduleNotice(""), 2600);
      }
    }
  };

  const toggleScheduleReminder = (key: string) => {
    setScheduleReminders((current) => {
      const next = new Set(current);
      const wasEnabled = next.has(key);
      if (wasEnabled) next.delete(key);
      else next.add(key);
      localStorage.setItem("cplus_schedule_reminders", JSON.stringify(Array.from(next)));
      setScheduleNotice(wasEnabled ? "أُلغي التذكير المحلي لهذا الموعد." : "حُفظ تذكير هذا الموعد على جهازك.");
      window.setTimeout(() => setScheduleNotice(""), 2600);
      return next;
    });
  };

  const currentProgram = programs.find((p) => p.id === selectedProgram);
  const playingEpisode = currentProgram?.episodes.find(
    (e) => e.id === playingEpisodeId,
  );

  return (
    <div className="cplus-spatial min-h-screen bg-background text-foreground font-[Cairo]" dir="rtl">
      {/* Header */}
      <header className="bg-[#1a1d5a] text-white">
        <div className="container py-10">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-[#FFD015] rounded-2xl flex items-center justify-center">
                <span className="text-2xl font-black text-[#222590]">C+</span>
              </div>
              <div>
                <h1 className="text-2xl font-black">أرشيف البرامج</h1>
                <p className="text-sm text-white/70 mt-1">
                  تصفح جميع برامج قناة سي بلس الفضائية وحلقاتها السابقة
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/lamma"
                className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-lg border border-[#FFD015]/40 bg-[#FFD015]/10 hover:bg-[#FFD015]/25 text-sm font-black text-[#FFD015] shadow-[0_0_16px_#FFD01530] transition-all duration-200 hover:scale-[1.03]"
              >
                <Users className="w-4 h-4" />
                لمة
              </Link>
              <Link
                to="/"
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-[#FFD015] hover:text-[#0f1130] font-bold text-sm transition-all"
              >
              <MobileNavMenu />
                <ArrowRight className="w-4 h-4" />
                العودة للرئيسية
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="container py-10">
        {!selectedProgram ? (
          <>
            {/* Today's Programs Countdown */}
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="mb-10 bg-gradient-to-l from-[#222590] to-[#1a1d5a] rounded-2xl p-6 text-white"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-xl bg-[#FFD015] flex items-center justify-center">
                  <Bell className="w-6 h-6 text-[#222590]" />
                </div>
                <div>
                  <h2 className="text-lg font-black">برامج اليوم — {todayArabicDay}</h2>
                  <p className="text-xs text-white/60">العدّاد حسب توقيتك المحلي</p>
                </div>
              </div>
              {isLoading ? (
                <div className="h-20 bg-white/10 rounded-xl animate-pulse" />
              ) : upcomingBroadcasts.length === 0 ? (
                <div className="bg-white/10 rounded-xl p-5 text-center">
                  <CalendarDays className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm opacity-70">
                    لا توجد برامج مجدولة لهذا اليوم حاليًا
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {upcomingBroadcasts.map((b, i) => {
                    const parsed = parseHhmm(b.episode.broadcastTime ?? "");
                    const todayDate = new Date(now);
                    const remaining = parsed
                      ? new Date(
                          todayDate.getFullYear(),
                          todayDate.getMonth(),
                          todayDate.getDate(),
                          parsed.h,
                          parsed.m,
                        ).getTime() - now
                      : 0;
                    return (
                      <motion.div
                        key={`${b.program.id}-${b.episode.id}`}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: i * 0.06 }}
                        className="bg-white/10 backdrop-blur rounded-xl p-4 flex items-center justify-between gap-3 border border-white/10"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{b.program.title}</p>
                          <p className="text-[11px] text-white/60 truncate mt-0.5">
                            {b.episode.title} — موعد البث {b.episode.broadcastTime}
                          </p>
                        </div>
                        <div className="text-left shrink-0">
                          <p className="font-black text-[#FFD015] tabular-nums text-lg leading-none">
                            {formatCountdown(remaining)}
                          </p>
                          <p className="text-[10px] text-white/50 mt-1">متبقي على البث</p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.section>

            {/* Weekly Interactive Schedule */}
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              id="weekly-schedule"
              className="mb-10 bg-white rounded-2xl border border-gray-100 p-6 scroll-mt-24"
            >
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <div className="w-11 h-11 rounded-xl bg-[#222590] flex items-center justify-center">
                  <CalendarDays className="w-6 h-6 text-[#FFD015]" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-[#222590]">جدول البرامج الأسبوعي</h2>
                  <p className="text-xs text-gray-500">انقر على أي برنامج لفتح حلقاته مباشرة</p>
                </div>
                <button
                  type="button"
                  onClick={shareWeeklySchedule}
                  className="mr-auto inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#222590]/20 px-3 text-xs font-bold text-[#222590] transition hover:border-[#FFD015] hover:bg-[#FFD015]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  مشاركة الجدول
                </button>
              </div>
              <p aria-live="polite" className={`min-h-5 text-xs font-bold ${scheduleNotice ? "text-[#222590]" : "text-transparent"}`}>{scheduleNotice || "جاهز"}</p>
              {isLoading ? (
                <div className="h-24 bg-gray-100 rounded-xl animate-pulse" />
              ) : weeklyRows.length === 0 ? (
                <div className="bg-gray-50 rounded-xl p-5 text-center text-gray-400 text-sm">
                  لم يتم تحديد مواعيد بث أسبوعية للبرامج بعد
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-[#222590] text-white">
                        <th className="py-3 px-4 text-right font-bold rounded-r-lg">اليوم</th>
                        <th className="py-3 px-4 text-right font-bold">البرنامج</th>
                        <th className="py-3 px-4 text-right font-bold">الحلقة / المحتوى</th>
                        <th className="py-3 px-4 text-right font-bold">التوقيت</th>
                        <th className="py-3 px-4 text-right font-bold rounded-l-lg">تذكير</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weeklyRows.map((row, i) => {
                        const reminderKey = `${row.day}-${row.program}-${row.episode}-${row.time}`;
                        const hasReminder = scheduleReminders.has(reminderKey);
                        return (
                    <tr
                      key={`${row.day}-${row.program}-${i}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                            const prog = programs.find((p) => p.title === row.program);
                            const ep = prog?.episodes.find((e) => e.title === row.episode);
                            if (prog && ep) {
                              playEpisode(prog.id, ep.id);
                            } else if (prog) {
                              setSelectedProgram(prog.id);
                              setPlayingEpisodeId(null);
                            }
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        const prog = programs.find((p) => p.title === row.program);
                        const ep = prog?.episodes.find((e) => e.title === row.episode);
                        if (prog && ep) playEpisode(prog.id, ep.id);
                        else if (prog) { setSelectedProgram(prog.id); setPlayingEpisodeId(null); }
                      }}
                      aria-label={`فتح ${row.program}، ${row.episode}، يوم ${row.day} الساعة ${row.time}`}
                      className="cursor-pointer border-b border-gray-50 transition-colors hover:bg-[#FFD015]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#222590]"
                        >
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full ${row.dayIndex === new Date().getDay() ? "bg-[#FFD015]" : "bg-gray-300"}`}
                              />
                              <span className={`font-bold ${row.dayIndex === new Date().getDay() ? "text-[#222590]" : "text-gray-700"}`}>
                                {row.day}
                              </span>
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-[#222590]">{row.program}</td>
                          <td className="py-3 px-4 text-gray-600">{row.episode}</td>
                          <td className="py-3 px-4 font-mono text-xs text-gray-500">{row.time}</td>
                          <td className="py-2 px-4">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleScheduleReminder(reminderKey);
                              }}
                              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590] ${hasReminder ? "bg-[#FFD015] text-[#0f1130]" : "bg-gray-100 text-[#222590] hover:bg-[#222590]/10"}`}
                              aria-pressed={hasReminder}
                            >
                              {hasReminder ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Bell className="h-3.5 w-3.5" aria-hidden="true" />}
                              {hasReminder ? "مفعّل" : "ذكّرني"}
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.section>

            {/* Programs Grid */}
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-white rounded-xl overflow-hidden border border-gray-100">
                    <div className="aspect-[16/9] bg-gray-200 animate-pulse" />
                    <div className="p-5 space-y-3">
                      <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4" />
                      <div className="h-3 bg-gray-100 rounded animate-pulse w-full" />
                      <div className="h-3 bg-gray-100 rounded animate-pulse w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isError ? (
              <div className="text-center py-16 text-gray-400">
                <Tv className="w-12 h-12 mx-auto mb-3 opacity-40" />
                <p className="text-base">تعذر تحميل البرامج مؤقتًا</p>
                <p className="text-sm mt-2 opacity-60">يرجى التحقق من الاتصال وإعادة المحاولة</p>
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {programs.length === 0 ? (
                <div className="col-span-full text-center py-16 text-gray-400">
                  <Tv className="w-14 h-14 mx-auto mb-4 opacity-40" />
                  <p className="text-base">لا توجد برامج في الأرشيف حاليًا</p>
                  <p className="text-sm mt-2 opacity-60">
                    تُضاف البرامج وحلقاتها من قبل إدارة القناة
                  </p>
                </div>
              ) : (
                programs.map((program, i) => (
                  <motion.div
                    key={program.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: i * 0.08 }}
                    onClick={() => {
                      // تشغيل الحلقة الموصى بها تلقائيًا إن وُجدت
                      if (program.recommendedEpisodeId) {
                        playEpisode(program.id, program.recommendedEpisodeId);
                      } else {
                        setSelectedProgram(program.id);
                        setPlayingEpisodeId(null);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      if (program.recommendedEpisodeId) playEpisode(program.id, program.recommendedEpisodeId);
                      else { setSelectedProgram(program.id); setPlayingEpisodeId(null); }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`فتح برنامج ${program.title}`}
                    className="group cursor-pointer overflow-hidden rounded-xl border border-gray-100 bg-white transition-all duration-300 hover:border-[#222590]/30 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
                    onMouseMove={(event) => {
                      if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      const px = (event.clientX - rect.left) / rect.width;
                      const py = (event.clientY - rect.top) / rect.height;
                      event.currentTarget.style.transform = `perspective(900px) rotateX(${(py - 0.5) * -12}deg) rotateY(${(px - 0.5) * 12}deg) translateY(-6px)`;
                      event.currentTarget.style.transformStyle = "preserve-3d";
                      event.currentTarget.style.boxShadow = "0 22px 48px -14px rgba(34, 37, 144, 0.4), 0 0 0 1px rgba(34, 37, 144, 0.25)";
                      event.currentTarget.style.setProperty("--prog-text-z", "translateZ(18px)");
                      event.currentTarget.style.setProperty("--prog-text-z-small", "translateZ(10px)");
                    }}
                    onMouseLeave={(event) => {
                      event.currentTarget.style.transform = "";
                      event.currentTarget.style.boxShadow = "";
                      event.currentTarget.style.removeProperty("--prog-text-z");
                      event.currentTarget.style.removeProperty("--prog-text-z-small");
                    }}
                  >
                    <div className="relative aspect-[16/9] overflow-hidden bg-[#222590]">
                      {program.imageUrl ? (
                        <div className="absolute inset-0 overflow-visible" style={{ transformStyle: "preserve-3d" }}>
                          <img
                            src={program.imageUrl}
                            alt={program.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            style={{ transformStyle: "preserve-3d", transition: "transform 500ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 200ms ease" }}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = "/media/logo_60536596.webp";
                            }}
                          />
                          <span aria-hidden="true" className="cplus-card-shimmer pointer-events-none absolute inset-0 z-10 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Tv className="w-12 h-12 text-white/40" />
                        </div>
                      )}
                      {program.episodes.length > 0 && (
                        <span className="absolute bottom-2 left-2 bg-black/70 text-white text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1">
                          <Play className="w-3 h-3" />
                          {program.episodes.length} حلقة
                        </span>
                      )}
                    </div>
                    {/* محتوى البطاقة: النصوص تبرز ثلاثي الأبعاد فوق سطح البطاقة عند التمرير */}
                    <div className="p-5" style={{ transformStyle: "preserve-3d" }}>
                      <h3 className="font-bold text-[#222590] mb-2 transition-transform duration-300 group-hover:text-[#1a1d5a]" style={{ transform: "var(--prog-text-z, none)" }}>
                        {program.title}
                      </h3>
                      {program.description && (
                        <p className="text-xs text-gray-500 line-clamp-2 mb-3 transition-transform duration-300" style={{ transform: "var(--prog-text-z-small, none)" }}>
                          {program.description}
                        </p>
                      )}
                      <div className="flex items-center justify-between transition-transform duration-300" style={{ transform: "var(--prog-text-z, none)" }}>
                        <span className="text-xs text-gray-400">
                          {program.episodes.length > 0
                            ? `آخر حلقة: ${getRelativeTime(program.episodes[program.episodes.length - 1].createdAt)}`
                            : "لا توجد حلقات بعد"}
                        </span>
                        <Link href={`/programs/${program.id}`} onClick={(event) => event.stopPropagation()} className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[#222590] transition hover:text-[#FFD015]">
                          صفحة البرنامج
                          <ChevronLeft className="w-3 h-3 rotate-180" />
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
            )}
          </>
        ) : (
          <>
            {/* Program Detail */}
            {currentProgram && (
              <>
                <button
                  onClick={() => {
                    setSelectedProgram(null);
                    setPlayingEpisodeId(null);
                  }}
                  className="mb-6 text-sm font-bold text-[#222590] hover:text-[#FFD015] transition-colors flex items-center gap-1"
                >
                  العودة للأرشيف
                  <ChevronLeft className="w-4 h-4 rotate-180" />
                </button>

                {/* Player */}
                {playingEpisode && (
                  <div id="archive-player" className="mb-8 bg-white rounded-xl overflow-hidden border border-gray-100">
                    <div className="bg-black">
                      <iframe
                        width="100%"
                        style={{ aspectRatio: "16/9", width: "100%", minHeight: 280 }}
                        src={`https://www.youtube.com/embed/${playingEpisode.youtubeId}?autoplay=1`}
                        title={playingEpisode.title}
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    </div>
                    <div className="p-5">
                      <h4 className="font-bold text-[#222590]">
                        {playingEpisode.title}
                      </h4>
                      {playingEpisode.description && (
                        <p className="text-sm text-gray-500 mt-1">
                          {playingEpisode.description}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Header */}
                <div className="flex items-center gap-4 bg-white rounded-xl p-5 border border-gray-100 mb-6">
                  {currentProgram.imageUrl && (
                    <img
                      src={currentProgram.imageUrl}
                      alt={currentProgram.title}
                      className="w-20 h-14 object-cover rounded-lg"
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = "/media/logo_60536596.webp";
                      }}
                    />
                  )}
                  <div>
                    <h3 className="text-lg font-bold text-[#222590]">
                      {currentProgram.title}
                    </h3>
                    {currentProgram.description && (
                      <p className="text-sm text-gray-500 mt-1">
                        {currentProgram.description}
                      </p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">
                      {currentProgram.episodes.length} حلقة متاحة
                    </p>
                  </div>
                </div>

                {/* Episodes Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {currentProgram.episodes.length === 0 ? (
                    <div className="col-span-full text-center py-12 text-gray-400 text-sm">
                      <Play className="w-8 h-8 mx-auto mb-3 opacity-40" />
                      <p>لا توجد حلقات لهذا البرنامج بعد</p>
                    </div>
                  ) : (
                    currentProgram.episodes.map((ep, i) => (
                      <motion.div
                        key={ep.id}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: i * 0.05 }}
                        className={`bg-white rounded-xl overflow-hidden border transition-all duration-300 cursor-pointer hover:shadow-lg ${
                          playingEpisodeId === ep.id
                            ? "border-[#FFD015] ring-2 ring-[#FFD015]/30"
                            : "border-gray-100 hover:border-[#222590]/30"
                        }`}
                        onClick={() => playEpisode(currentProgram.id, ep.id)}
                      >
                        <div className="relative aspect-video overflow-hidden bg-black group">
                          <img
                            src={`https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`}
                            alt={ep.title}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.src = `https://i.ytimg.com/vi/${ep.youtubeId}/mqdefault.jpg`;
                            }}
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/50 transition-colors">
                            <div
                              className={`w-12 h-12 rounded-full flex items-center justify-center ${
                                playingEpisodeId === ep.id
                                  ? "bg-[#FFD015]"
                                  : "bg-white/90"
                              }`}
                            >
                              <Play
                                className={`w-5 h-5 ${
                                  playingEpisodeId === ep.id
                                    ? "text-[#0f1130]"
                                    : "text-[#222590]"
                                }`}
                              />
                            </div>
                          </div>
                          {currentProgram.recommendedEpisodeId === ep.id && (
                            <span className="absolute top-2 right-2 bg-[#FFD015] text-[#0f1130] text-[10px] font-black px-2 py-0.5 rounded flex items-center gap-1 z-10">
                              <Star className="w-3 h-3" /> الموصى بها
                            </span>
                          )}
                          <span
                            className={`absolute top-2 left-2 text-white text-[10px] font-bold px-2 py-0.5 rounded ${
                              currentProgram.recommendedEpisodeId === ep.id
                                ? "bg-black/70"
                                : "bg-[#222590]"
                            }`}
                          >
                            الحلقة {i + 1}
                          </span>
                        </div>
                        <div className="p-4">
                          <h4 className="text-sm font-bold text-gray-800 line-clamp-1">
                            {ep.title}
                          </h4>
                          <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                            <Clock className="w-3 h-3" />
                            <span>{getRelativeTime(ep.createdAt)}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))
                  )}
                </div>
              </>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#1a1d5a] text-white mt-10">
        <div className="container py-6 flex items-center justify-between flex-wrap gap-3">
          <span className="text-sm text-white/70">
            قناة سي بلس الفضائية — أرشيف البرامج
          </span>
          <Link
            to="/"
            className="text-sm font-bold text-[#FFD015] flex items-center gap-1 hover:gap-2 transition-all"
          >
            <HomeIcon className="w-4 h-4" />
            الرئيسية
          </Link>
        </div>
      </footer>
    </div>
  );
}
