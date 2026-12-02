import MobileNavMenu from "@/components/MobileNavMenu";
/**
 * CPlus TV - أكاديمية صناع المحتوى (أرشيف)
 * صفحة مخصصة لتصفح جميع كورسات أكاديمية صناع المحتوى ودروسها
 * Broadcast Authority Design: Blue #222590, Gold #FFD015, Cairo font, RTL
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  GraduationCap,
  Play,
  ChevronLeft,
  Star,
  Clock,
  ArrowRight,
  CheckCircle2,
  Circle,
  BookOpen,
  Home as HomeIcon,
  Users,
} from "lucide-react";
import { trpc } from "@/lib/trpc";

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
    /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  return match?.[1] ?? null;
}

export default function AcademyArchive() {
  const { data: coursesData, isLoading, isError } = trpc.academy.useQuery(undefined, {
    refetchInterval: 15000,
  });
  const lessonViewMutation = trpc.recordLessonView.useMutation();
  const utils = trpc.useUtils();
  const [courses, setCourses] = useState<
    {
      id: string;
      name: string;
      description: string;
      imageUrl: string;
      recommendedLessonId: string | null;
      lessons: {
        id: string;
        youtubeUrl: string;
        youtubeId: string;
        title: string;
        description: string;
        createdAt: string;
      }[];
    }[]
  >([]);

  useEffect(() => {
    if (!coursesData) return;
    setCourses(
      coursesData.map((c) => ({
        id: String(c.id),
        name: c.name ?? "",
        description: c.description ?? "",
        imageUrl: c.imageUrl ?? "",
        recommendedLessonId: c.recommendedLessonId ? String(c.recommendedLessonId) : null,
        lessons: (c.lessons ?? []).map((l) => ({
          id: String(l.id),
          youtubeUrl: l.youtubeUrl ?? "",
          youtubeId: l.youtubeId ?? extractYoutubeId(l.youtubeUrl ?? "") ?? "",
          title: l.title ?? "",
          description: l.description ?? "",
          createdAt: new Date(l.createdAt).toISOString(),
        })),
      })),
    );
  }, [coursesData]);

  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [playingLessonId, setPlayingLessonId] = useState<string | null>(null);
  const [completedLessonIds, setCompletedLessonIds] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("cplus-academy-completed-lessons");
      return saved ? (JSON.parse(saved) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const toggleLessonComplete = (lessonId: string) => {
    setCompletedLessonIds((current) => {
      const next = { ...current, [lessonId]: !current[lessonId] };
      if (!next[lessonId]) delete next[lessonId];
      try {
        localStorage.setItem("cplus-academy-completed-lessons", JSON.stringify(next));
      } catch {
        // قد يمنع المتصفح التخزين المحلي في وضع الخصوصية.
      }
      return next;
    });
  };

  const courseProgress = (course: typeof courses[number]) => {
    if (course.lessons.length === 0) return 0;
    return Math.round((course.lessons.filter((lesson) => completedLessonIds[lesson.id]).length / course.lessons.length) * 100);
  };

  const playLesson = (courseId: string, lessonId: string) => {
    setPlayingLessonId(lessonId);
    setSelectedCourse(courseId);
    const numId = Number(lessonId);
    if (!Number.isNaN(numId)) {
      lessonViewMutation.mutate({ lessonId: numId });
      utils.academy.invalidate();
    }
    const el = document.getElementById("academy-player");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const currentCourse = courses.find((c) => c.id === selectedCourse);
  const playingLesson = currentCourse?.lessons.find(
    (l) => l.id === playingLessonId,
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
                <h1 className="text-2xl font-black">أكاديمية صناع المحتوى</h1>
                <p className="text-sm text-white/70 mt-1">
                  كورسات ودروس مجانية لصناع المحتوى من قناة سي بلس الفضائية
                </p>
              </div>
            </div>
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
      </header>

      <main className="container py-10">
        {!selectedCourse ? (
          <>
            {/* Courses Grid */}
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="bg-white rounded-xl overflow-hidden border border-gray-100"
                  >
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
                <GraduationCap className="w-12 h-12 mx-auto mb-3 opacity-40" />
                <p className="text-base">تعذر تحميل الكورسات مؤقتًا</p>
                <p className="text-sm mt-2 opacity-60">
                  يرجى التحقق من الاتصال وإعادة المحاولة
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {courses.length === 0 ? (
                  <div className="col-span-full text-center py-16 text-gray-400">
                    <GraduationCap className="w-14 h-14 mx-auto mb-4 opacity-40" />
                    <p className="text-base">لا توجد كورسات في الأكاديمية حاليًا</p>
                    <p className="text-sm mt-2 opacity-60">
                      تُضاف الكورسات والدروس من قبل إدارة القناة قريبًا
                    </p>
                  </div>
                ) : (
                  courses.map((course, i) => (
                    <motion.div
                      key={course.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: i * 0.08 }}
                      role="button"
                      tabIndex={0}
                      aria-label={`فتح مسار ${course.name}`}
                      onClick={() => {
                        if (course.recommendedLessonId) {
                          playLesson(course.id, course.recommendedLessonId);
                        } else {
                          setSelectedCourse(course.id);
                          setPlayingLessonId(null);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        if (course.recommendedLessonId) playLesson(course.id, course.recommendedLessonId);
                        else { setSelectedCourse(course.id); setPlayingLessonId(null); }
                      }}
                      className="group cursor-pointer overflow-hidden rounded-xl border border-gray-100 bg-white transition-all duration-300 hover:border-[#222590]/30 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-[#222590]">
                        {course.imageUrl ? (
                          <img
                            src={course.imageUrl}
                            alt={course.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = "/media/logo_60536596.webp";
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <GraduationCap className="w-12 h-12 text-white/40" />
                          </div>
                        )}
                        {course.lessons.length > 0 && (
                          <span className="absolute bottom-2 left-2 bg-black/70 text-white text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1">
                            <Play className="w-3 h-3" />
                            {course.lessons.length} درس
                          </span>
                        )}
                      </div>
                      <div className="p-5">
                        <div className="mb-3 flex items-center justify-between gap-2 text-[11px] font-bold text-[#222590]">
                          <span className="flex items-center gap-1"><BookOpen className="h-3.5 w-3.5 text-[#FFD015]" />مسار تعلم</span>
                          <span>{courseProgress(course)}% مكتمل</span>
                        </div>
                        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-[#222590]/10"><div className="h-full rounded-full bg-[#FFD015] transition-[width] duration-300" style={{ width: `${courseProgress(course)}%` }} /></div>
                        <h3 className="font-bold text-[#222590] mb-2 group-hover:text-[#1a1d5a]">
                          {course.name}
                        </h3>
                        {course.description && (
                          <p className="text-xs text-gray-500 line-clamp-2 mb-3">
                            {course.description}
                          </p>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-gray-400">
                            {course.lessons.length > 0
                              ? `آخر درس: ${getRelativeTime(course.lessons[course.lessons.length - 1].createdAt)}`
                              : "لا توجد دروس بعد"}
                          </span>
                          <span className="text-xs font-bold text-[#222590] flex items-center gap-1">
                            تصفح الدروس
                            <ChevronLeft className="w-3 h-3 rotate-180" />
                          </span>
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
            {/* Course Detail */}
            {currentCourse && (
              <>
                <button
                  onClick={() => {
                    setSelectedCourse(null);
                    setPlayingLessonId(null);
                  }}
                  className="mb-6 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-bold text-[#222590] transition-colors hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
                >
                  العودة للأرشيف
                  <ChevronLeft className="w-4 h-4 rotate-180" />
                </button>

                {/* Player */}
                {playingLesson && (
                  <div
                    id="academy-player"
                    className="mb-8 bg-white rounded-xl overflow-hidden border border-gray-100"
                  >
                    <div className="bg-black">
                      <iframe
                        width="100%"
                        style={{ aspectRatio: "16/9", width: "100%", minHeight: 280 }}
                        src={`https://www.youtube.com/embed/${playingLesson.youtubeId}?autoplay=1`}
                        title={playingLesson.title}
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    </div>
                    <div className="p-5">
                      <h4 className="font-bold text-[#222590]">{playingLesson.title}</h4>
                      {playingLesson.description && (
                        <p className="text-sm text-gray-500 mt-1">
                          {playingLesson.description}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Header */}
                <div className="flex items-center gap-4 bg-white rounded-xl p-5 border border-gray-100 mb-6">
                  {currentCourse.imageUrl && (
                    <img
                      src={currentCourse.imageUrl}
                      alt={currentCourse.name}
                      className="w-20 h-14 object-cover rounded-lg"
                      loading="lazy"
                      decoding="async"
                      onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/media/logo_60536596.webp"; }}
                    />
                  )}
                  <div>
                    <h3 className="text-lg font-bold text-[#222590]">
                      {currentCourse.name}
                    </h3>
                    {currentCourse.description && (
                      <p className="text-sm text-gray-500 mt-1">
                        {currentCourse.description}
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-3">
                      <p className="text-xs text-gray-400">{currentCourse.lessons.length} درس متاح</p>
                      <p className="text-xs font-bold text-[#222590]">{courseProgress(currentCourse)}% مكتمل</p>
                    </div>
                    <div className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-[#222590]/10"><div className="h-full rounded-full bg-[#FFD015] transition-[width] duration-300" style={{ width: `${courseProgress(currentCourse)}%` }} /></div>
                  </div>
                </div>

                {/* Lessons Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {currentCourse.lessons.length === 0 ? (
                    <div className="col-span-full text-center py-12 text-gray-400 text-sm">
                      <Play className="w-8 h-8 mx-auto mb-3 opacity-40" />
                      <p>لا توجد دروس لهذا الكورس بعد</p>
                    </div>
                  ) : (
                    currentCourse.lessons.map((lesson, i) => (
                      <motion.div
                        key={lesson.id}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: i * 0.05 }}
                        role="button"
                        tabIndex={0}
                        aria-label={`تشغيل الدرس ${lesson.title}`}
                        className={`bg-white rounded-xl overflow-hidden border transition-all duration-300 cursor-pointer hover:shadow-lg ${
                          playingLessonId === lesson.id
                            ? "border-[#FFD015] ring-2 ring-[#FFD015]/30"
                            : "border-gray-100 hover:border-[#222590]/30"
                        }`}
                        onClick={() => playLesson(currentCourse.id, lesson.id)}
                        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); playLesson(currentCourse.id, lesson.id); } }}
                      >
                        <div className="relative aspect-video overflow-hidden bg-black group">
                          <img
                            src={`https://i.ytimg.com/vi/${lesson.youtubeId}/hqdefault.jpg`}
                            alt={lesson.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              if (e.currentTarget.src.includes("hqdefault")) {
                                e.currentTarget.src = `https://i.ytimg.com/vi/${lesson.youtubeId}/mqdefault.jpg`;
                              } else {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/media/logo_60536596.webp";
                              }
                            }}
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/50 transition-colors">
                            <div
                              className={`w-12 h-12 rounded-full flex items-center justify-center ${
                                playingLessonId === lesson.id
                                  ? "bg-[#FFD015]"
                                  : "bg-white/90"
                              }`}
                            >
                              <Play
                                className={`w-5 h-5 ${
                                  playingLessonId === lesson.id
                                    ? "text-[#0f1130]"
                                    : "text-[#222590]"
                                }`}
                              />
                            </div>
                          </div>
                          {currentCourse.recommendedLessonId === lesson.id && (
                            <span className="absolute top-2 right-2 bg-[#FFD015] text-[#0f1130] text-[10px] font-black px-2 py-0.5 rounded flex items-center gap-1 z-10">
                              <Star className="w-3 h-3" /> الموصى به
                            </span>
                          )}
                          <span
                            className={`absolute top-2 left-2 text-white text-[10px] font-bold px-2 py-0.5 rounded ${
                              currentCourse.recommendedLessonId === lesson.id
                                ? "bg-black/70"
                                : "bg-[#222590]"
                            }`}
                          >
                            الدرس {i + 1}
                          </span>
                        </div>
                        <div className="p-4">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black text-[#222590]">الدرس {i + 1}</span>
                            <button type="button" onClick={(event) => { event.stopPropagation(); toggleLessonComplete(lesson.id); }} aria-pressed={Boolean(completedLessonIds[lesson.id])} className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590] ${completedLessonIds[lesson.id] ? "bg-emerald-50 text-emerald-700" : "bg-gray-50 text-gray-500 hover:bg-[#FFD015]/15 hover:text-[#222590]"}`}>
                              {completedLessonIds[lesson.id] ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                              {completedLessonIds[lesson.id] ? "مكتمل" : "تحديد كمكتمل"}
                            </button>
                          </div>
                          <h4 className="text-sm font-bold text-gray-800 line-clamp-1">
                            {lesson.title}
                          </h4>
                          <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                            <Clock className="w-3 h-3" />
                            <span>{getRelativeTime(lesson.createdAt)}</span>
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
            قناة سي بلس الفضائية — أكاديمية صناع المحتوى
          </span>
          <div className="flex items-center gap-4">
            <Link
              to="/lamma"
              className="hidden sm:flex items-center gap-1 rounded-lg border border-[#FFD015]/40 bg-[#FFD015]/10 px-3 py-1.5 text-sm font-black text-[#FFD015] shadow-[0_0_16px_#FFD01530] transition-all duration-200 hover:bg-[#FFD015]/25 hover:scale-[1.03]"
            >
              <Users className="w-4 h-4" />
              لمة
            </Link>
            <Link
              to="/"
              className="text-sm font-bold text-[#FFD015] flex items-center gap-1 hover:gap-2 transition-all"
            >
              <HomeIcon className="w-4 h-4" />
              الرئيسية
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
