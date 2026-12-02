/**
 * قالب تجريبي C — "المجلة الإخبارية" (Editorial Light)
 * تصميم مجلة إخبارية حديثة: خلفية فاتحة دافئة، عناوين كبيرة بخط عريض،
 * بطاقة أخبار افتتاحية كبيرة + شبكة، تفاصيل ذهبية دقيقة، إحساس صحافة فاخرة.
 * نفس المحتوى الفعلي من قاعدة البيانات — لا يمس أي ميزة.
 */
import { useState } from "react";
import { motion } from "framer-motion";
import {
  Radio,
  Clock,
  Newspaper,
  Phone,
  User,
  BookOpen,
  Play,
  ExternalLink,
  ArrowLeft,
} from "lucide-react";
import { Link } from "wouter";
import { useSiteData, SOCIAL_LINKS, CONTACT_PHONE, AUTO_NEWS, LOGO_URL, extractVideoId } from "@/templates/SharedData";

const SOCIAL_ICONS: Record<string, (props: { className?: string }) => React.ReactNode> = {
  youtube: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1 31.4 31.4 0 0 0 .5-5.8 31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4L15.8 12l-6.2 3.6z" />
    </svg>
  ),
  facebook: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 22 12z" />
    </svg>
  ),
  tiktok: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M19.6 6.3a4.8 4.8 0 0 1-3.5-1.5v9.8a5.8 5.8 0 1 1-5.8-5.8c.4 0 .8 0 1.2.1v3a2.8 2.8 0 1 0 1.6 2.7V2.4h3a4.8 4.8 0 0 0 3.5 3.9z" />
    </svg>
  ),
  instagram: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2 0 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.9.9 1.4.2.4.3 1 .4 2.2 0 1.2.1 1.6.1 4.8s0 3.6-.1 4.8c0 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.9.7-1.4.9-.4.2-1 .3-2.2.4-1.2 0-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2 0-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.9-.9-1.4-.2-.4-.3-1-.4-2.2 0-1.2-.1-1.6-.1-4.8s0-3.6.1-4.8c0-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.9-.7 1.4-.9.4-.2 1-.3 2.2-.4 1.2 0 1.6-.1 4.8-.1zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm6.4-.7a1.2 1.2 0 1 0-2.3 0 1.2 1.2 0 0 0 2.3 0zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />
    </svg>
  ),
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-8">
      <div className="flex items-center gap-3">
        <div className="w-10 h-1 bg-[#FFD015]" />
        <h2 className="text-3xl font-black text-[#1a1a2e]" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>{children}</h2>
      </div>
      <div className="h-px flex-1 bg-[#1a1a2e]/10 mr-6" />
    </div>
  );
}

export default function TemplateC() {
  const { isLive, liveStreamId, nextStreamAt, videos, news, breaking, programs, courses, ads } = useSiteData();
  const [selectedProgram, setSelectedProgram] = useState<any>(null);
  const [selectedCourse, setSelectedCourse] = useState<any>(null);

  return (
    <div dir="rtl" className="min-h-screen bg-[#faf8f3] text-[#1a1a2e] font-[Cairo]">
      {/* Top bar */}
      <div className="bg-[#1a1a2e] text-white/80 text-[11px]">
        <div className="container flex items-center justify-between py-1.5">
          <span>قناة سي بلس الفضائية — إخبار على مدار الساعة</span>
          <div className="flex items-center gap-4">
            <a href={`tel:${CONTACT_PHONE}`} className="flex items-center gap-1.5 text-[#FFD015] font-bold">
              <Phone className="w-3 h-3" /> {CONTACT_PHONE}
            </a>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="bg-[#faf8f3] border-b-2 border-[#1a1a2e] sticky top-0 z-40">
        <div className="container flex items-center justify-between py-4">
          <Link href="/" className="flex items-center gap-3">
            <img src={LOGO_URL} alt="CPlus TV" className="h-14 w-14 object-contain" />
            <div>
              <h1 className="text-3xl font-black leading-tight text-[#1a1a2e]">CPlus<span className="text-[#222590]">TV</span></h1>
              <p className="text-[10px] text-gray-500 tracking-wider">قناة سي بلس الفضائية</p>
            </div>
          </Link>
          <nav className="flex items-center gap-1 md:gap-2 text-sm font-bold">
            <Link href="/programs" className="px-3 py-2 hover:bg-[#1a1a2e]/5 transition-colors text-gray-600 hover:text-[#222590]">البرامج</Link>
            <Link href="/academy" className="hidden md:block px-3 py-2 hover:bg-[#1a1a2e]/5 transition-colors text-gray-600 hover:text-[#222590]">الأكاديمية</Link>
            <Link href="/about" className="px-3 py-2 hover:bg-[#1a1a2e]/5 transition-colors text-gray-600 hover:text-[#222590]">من نحن</Link>
            <span className={`mr-2 hidden md:flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-black ${isLive ? "bg-red-600 text-white" : "bg-gray-200 text-gray-500"}`}>
              <Radio className="w-3 h-3" /> {isLive ? "مباشر" : "غير متصل"}
            </span>
          </nav>
        </div>
      </header>

      {/* Breaking strip */}
      <div className="border-b border-[#1a1a2e]/10 bg-white">
        <div className="container flex items-center gap-4 py-2">
          <span className="shrink-0 flex items-center gap-1.5 text-[10px] font-black text-red-600 bg-red-600/10 px-2.5 py-1">
            <div className="w-2 h-2 bg-red-600 rounded-full animate-pulse" /> عاجل
          </span>
          <div className="overflow-hidden flex-1">
            <div className="animate-marquee flex gap-12 whitespace-nowrap text-xs font-medium text-gray-700">
              {(breaking.length > 0 ? breaking.map((b: any) => b.text) : ["بث مباشر: قناة سي بلس تغطي أحدث التطورات السياسية والأمنية في العراق والمنطقة"]).map((t: string, i: number) => (
                <span key={i}>{t}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Broadcast */}
      <section id="live" className="container py-12">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-2 mb-4">
              {isLive ? (
                <span className="flex items-center gap-1.5 px-3 py-1 bg-red-600 text-white text-[10px] font-black">
                  <Radio className="w-3 h-3 animate-pulse" /> بث مباشر
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-3 py-1 bg-gray-200 text-gray-600 text-[10px] font-bold">
                  <Clock className="w-3 h-3" /> خارج البث
                </span>
              )}
            </div>
            <div className="relative overflow-hidden bg-black aspect-video shadow-2xl">
              {isLive && liveStreamId ? (
                <iframe
                  src={`https://www.youtube.com/embed/${extractVideoId(liveStreamId)}?autoplay=0`}
                  className="absolute inset-0 w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  title="البث المباشر"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#1a1a2e]">
                  <div className="w-20 h-20 rounded-full border border-white/20 flex items-center justify-center">
                    <Radio className="w-8 h-8 text-white/30" />
                  </div>
                  <p className="text-white/50 text-sm">لا يوجد بث مباشر حاليًا</p>
                </div>
              )}
            </div>
            {nextStreamAt && !isLive && (
              <div className="mt-4 flex items-center gap-2 text-xs text-[#222590] font-black">
                <Clock className="w-4 h-4" /> البث القادم المتوقع: {nextStreamAt}
              </div>
            )}
          </div>
          <aside className="lg:col-span-4 flex flex-col gap-5">
            <div className="bg-[#1a1a2e] text-white rounded-sm p-5">
              <div className="flex items-center gap-2 text-[#FFD015] text-xs font-black mb-4">
                <Newspaper className="w-4 h-4" /> شريط الأخبار التلقائي
              </div>
              {AUTO_NEWS.slice(0, 7).map((t, i) => (
                <div key={i} className="flex items-start gap-2.5 py-2 border-b border-white/10 last:border-0 text-xs text-white/80">
                  <span className="text-[#FFD015] font-black">{String(i + 1).padStart(2, "0")}</span>
                  {t}
                </div>
              ))}
            </div>
            {/* Top ads */}
            {ads.top.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {ads.top.map((ad: any) => (
                  <a key={ad.id} href={ad.linkUrl || "#"} target="_blank" rel="noopener noreferrer" className="max-h-24 rounded-sm overflow-hidden bg-white border border-gray-100">
                    {ad.imageUrl ? <img src={ad.imageUrl} alt={ad.title} className="h-24 w-auto object-contain" loading="lazy" /> :
                      <span className="px-5 py-3 bg-gray-100 rounded-sm text-[10px] font-bold text-gray-500">{ad.title}</span>}
                  </a>
                ))}
              </div>
            )}
          </aside>
        </div>
      </section>

      {/* Programs */}
      <section className="container py-12">
        <SectionTitle>برامج القناة</SectionTitle>
        {selectedProgram ? (
          <div className="bg-white rounded-sm shadow-sm p-6 border border-gray-100">
            <h3 className="text-2xl font-black mb-2" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>{selectedProgram.title}</h3>
            <p className="text-xs text-gray-500 mb-5">{selectedProgram.description}</p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {selectedProgram.episodes.map((ep: any) => (
                <a key={ep.id} href={`https://www.youtube.com/watch?v=${ep.youtubeId}`} target="_blank" rel="noopener noreferrer"
                  className="group bg-[#faf8f3] rounded-sm overflow-hidden border border-gray-100 hover:shadow-md transition-all">
                  <div className="relative aspect-video">
                    <img src={`https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`} alt={ep.title} loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  </div>
                  <div className="p-3 text-xs font-bold">{ep.title}</div>
                </a>
              ))}
            </div>
            <button onClick={() => setSelectedProgram(null)} className="mt-5 flex items-center gap-1.5 text-xs font-black text-[#222590] hover:text-[#c9a200]">
              <ArrowLeft className="w-3.5 h-3.5" /> العودة للبرامج
            </button>
          </div>
        ) : programs.length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm bg-white rounded-sm">لا توجد برامج بعد</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(programs as any[]).map((p, i) => (
              <motion.button key={p.id} onClick={() => setSelectedProgram(p)}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300">
                <div className="relative aspect-video overflow-hidden">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  ) : (
                    <div className="w-full h-full bg-[#222590]/10 flex items-center justify-center"><BookOpen className="w-10 h-10 text-[#222590]/30" /></div>
                  )}
                  <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#1a1a2e] text-white text-[10px] font-black">{p.episodes.length} حلقة</div>
                </div>
                <div className="p-5">
                  <span className="text-[10px] font-black text-[#c9a200]">برنامج</span>
                  <h3 className="text-lg font-black mt-1" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>{p.title}</h3>
                  <p className="text-xs text-gray-500 mt-2 line-clamp-2">{p.description}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* Featured news + grid */}
      <section className="container py-12">
        <SectionTitle>آخر الأخبار</SectionTitle>
        {news.length > 0 && (
          <div className="grid lg:grid-cols-2 gap-8 mb-10">
            <motion.button onClick={() => (window.location.href = `/news/${news[0].id}`)}
              initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.5 }}
              className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-xl transition-all">
              <div className="relative aspect-[16/9] overflow-hidden">
                {news[0].imageUrl ? <img src={news[0].imageUrl} alt={news[0].title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" /> :
                  <div className="w-full h-full bg-[#1a1a2e]/10" />}
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-5">
                  <span className="px-2 py-0.5 bg-[#FFD015] text-[1a1a2e] text-[10px] font-black">{news[0].category}</span>
                  <h3 className="text-xl font-black text-white mt-2" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>{news[0].title}</h3>
                </div>
              </div>
            </motion.button>
            <div className="grid gap-4">
              {news.slice(1, 4).map((n: any, i: number) => (
                <motion.button key={n.id} onClick={() => (window.location.href = `/news/${n.id}`)}
                  initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.08 }}
                  className="group flex gap-4 text-right bg-white rounded-sm p-4 shadow-sm hover:shadow-md transition-all">
                  <div className="shrink-0 w-28 h-24 rounded-sm overflow-hidden">
                    {n.imageUrl ? <img src={n.imageUrl} alt={n.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                      <div className="w-full h-full bg-[#1a1a2e]/10" />}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black text-[#c9a200]">{n.category}</span>
                    <h3 className="font-black text-sm line-clamp-2 mt-0.5">{n.title}</h3>
                    <p className="text-xs text-gray-500 line-clamp-2 mt-1">{n.description}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
        )}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {news.slice(4, 8).map((n: any, i: number) => (
            <motion.button key={n.id} onClick={() => (window.location.href = `/news/${n.id}`)}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-md transition-all">
              <div className="relative aspect-[16/9] overflow-hidden">
                {n.imageUrl ? <img src={n.imageUrl} alt={n.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                  <div className="w-full h-full bg-[#1a1a2e]/10" />}
              </div>
              <div className="p-4">
                <span className="text-[10px] font-black text-[#c9a200]">{n.category}</span>
                <h3 className="font-black text-sm line-clamp-2 mt-1">{n.title}</h3>
              </div>
            </motion.button>
          ))}
          {news.length === 0 && <div className="col-span-full text-center py-12 text-gray-400 text-sm bg-white rounded-sm">لا توجد أخبار بعد</div>}
        </div>
      </section>

      {/* Videos */}
      <section className="bg-white py-12 border-y border-gray-100">
        <div className="container">
          <SectionTitle>فيديوهات القناة</SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos.slice(0, 6).map((v: any, i: number) => (
              <motion.a key={v.id} href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer"
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: (i % 3) * 0.08 }}
                className="group">
                <div className="relative aspect-video overflow-hidden rounded-sm">
                  <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt={v.title} loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-[#FFD015] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                      <Play className="w-5 h-5 text-[#1a1a2e]" />
                    </div>
                  </div>
                </div>
                <div className="pt-3">
                  <span className="px-2 py-0.5 bg-[#222590]/10 text-[#222590] text-[10px] font-black">{v.category}</span>
                  <h3 className="font-black text-sm line-clamp-2 mt-1.5">{v.title}</h3>
                </div>
              </motion.a>
            ))}
            {videos.length === 0 && <div className="col-span-full text-center py-12 text-gray-400 text-sm">لا توجد فيديوهات بعد</div>}
          </div>
        </div>
      </section>

      {/* Academy */}
      <section className="container py-12">
        <SectionTitle>أكاديمية صناع المحتوى</SectionTitle>
        {selectedCourse ? (
          <div className="bg-white rounded-sm shadow-sm p-6 border border-gray-100">
            <h3 className="text-2xl font-black mb-2" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>{selectedCourse.title}</h3>
            <p className="text-xs text-gray-500 mb-5">{selectedCourse.description}</p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {selectedCourse.lessons.map((l: any) => (
                <a key={l.id} href={`https://www.youtube.com/watch?v=${l.youtubeId}`} target="_blank" rel="noopener noreferrer"
                  className="group bg-[#faf8f3] rounded-sm overflow-hidden border border-gray-100 hover:shadow-md transition-all">
                  <div className="relative aspect-video">
                    <img src={`https://i.ytimg.com/vi/${l.youtubeId}/hqdefault.jpg`} alt={l.title} loading="lazy" className="w-full h-full object-cover" />
                  </div>
                  <div className="p-3 text-xs font-bold">{l.title}</div>
                </a>
              ))}
            </div>
            <button onClick={() => setSelectedCourse(null)} className="mt-5 flex items-center gap-1.5 text-xs font-black text-[#222590] hover:text-[#c9a200]">
              <ArrowLeft className="w-3.5 h-3.5" /> العودة للأكاديمية
            </button>
          </div>
        ) : courses.length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm bg-white rounded-sm">لا توجد دورات بعد</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(courses as any[]).map((c, i) => (
              <motion.button key={c.id} onClick={() => setSelectedCourse(c)}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300">
                <div className="relative aspect-video overflow-hidden">
                  {c.imageUrl ? <img src={c.imageUrl} alt={c.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                    <div className="w-full h-full bg-[#222590]/10 flex items-center justify-center"><BookOpen className="w-10 h-10 text-[#222590]/30" /></div>}
                  <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#1a1a2e] text-white text-[10px] font-black">{c.lessons.length} درس</div>
                </div>
                <div className="p-5">
                  <span className="text-[10px] font-black text-[#c9a200]">دورة تدريبية</span>
                  <h3 className="text-lg font-black mt-1" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>{c.title}</h3>
                  <p className="text-xs text-gray-500 mt-2 line-clamp-2">{c.description}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* Social */}
      <section className="bg-[#1a1a2e] text-white py-14">
        <div className="container">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 border border-[#FFD015]/40 text-[#FFD015] rounded-full px-4 py-1.5 mb-3">
              <Newspaper className="w-3.5 h-3.5" />
              <span className="text-xs font-black">تابعنا على منصات التواصل</span>
            </div>
            <h2 className="text-3xl font-black" style={{ fontFamily: "'Amiri', 'Cairo', serif" }}>لمسة واحدة للبقاء معنا</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-2xl mx-auto">
            {SOCIAL_LINKS.map((s, i) => (
              <motion.a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer"
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="group flex flex-col items-center gap-3 p-6 border border-white/10 hover:border-[#FFD015] hover:bg-[#FFD015]/5 transition-all duration-300">
                <div className="w-14 h-14 rounded-full bg-white/5 group-hover:bg-[#FFD015]/10 flex items-center justify-center transition-colors text-[#FFD015]">
                  {SOCIAL_ICONS[s.icon] ? SOCIAL_ICONS[s.icon]({ className: "w-7 h-7" }) : <ExternalLink className="w-7 h-7" />}
                </div>
                <span className="font-black text-sm">{s.name}</span>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#12121f] text-white/60">
        <div className="container py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <img src={LOGO_URL} alt="CPlus TV" className="h-9 w-9 object-contain" />
            <div>
              <div className="font-black text-white text-sm">CPlus TV</div>
              <div>قناة سي بلس الفضائية — جميع الحقوق محفوظة</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/about" className="hover:text-[#FFD015]">من نحن</Link>
            <Link href="/programs" className="hover:text-[#FFD015]">البرامج</Link>
            <a href={`tel:${CONTACT_PHONE}`} className="hover:text-[#FFD015]">{CONTACT_PHONE}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
