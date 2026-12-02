/**
 * قالب تجريبي B — "استوديو القناة" (Channel Studio)
 * الهوية الكاملة لقناة سي بلس: أزرق #222590 + ذهبي #FFD015، خطوط مائلة (clip-path)،
 * شريط أخبار سفلي ثابت، بطاقات بأركان مائلة، إحساس بث تلفزيوني.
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
  Zap,
  TrendingUp,
} from "lucide-react";
import { Link } from "wouter";
import { useSiteData, SOCIAL_LINKS, CONTACT_PHONE, AUTO_NEWS, LOGO_URL, extractVideoId } from "@/templates/SharedData";

const SLANT: React.CSSProperties = { clipPath: "polygon(0 0, 100% 0, calc(100% - 2rem) 100%, 0 100%)" };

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

export default function TemplateB() {
  const { isLive, liveStreamId, nextStreamAt, videos, news, breaking, programs, courses, ads } = useSiteData();
  const [selectedProgram, setSelectedProgram] = useState<any>(null);
  const [selectedCourse, setSelectedCourse] = useState<any>(null);

  return (
    <div dir="rtl" className="min-h-screen bg-[#f4f5fa] text-gray-900 font-[Cairo]">
      {/* Broadcast header band */}
      <div className="bg-[#222590] text-white overflow-hidden">
        <div className="container flex items-center justify-between py-2 text-[11px]">
          <div className="flex items-center gap-3">
            {isLive ? (
              <span className="flex items-center gap-1.5 bg-red-600 px-2.5 py-0.5 rounded-sm font-black">
                <Radio className="w-3 h-3 animate-pulse" /> مباشر
              </span>
            ) : (
              <span className="flex items-center gap-1.5 bg-white/10 px-2.5 py-0.5 rounded-sm font-bold text-white/70">
                <Clock className="w-3 h-3" /> خارج البث
              </span>
            )}
            <span className="text-white/70 hidden md:inline">قناة سي بلس الفضائية — بث إخباري على مدار الساعة</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="w-3 h-3 text-[#FFD015]" />
            <a href={`tel:${CONTACT_PHONE}`} className="text-[#FFD015] font-black">{CONTACT_PHONE}</a>
          </div>
        </div>
      </div>

      {/* Main header */}
      <header className="bg-white shadow-sm sticky top-0 z-40">
        <div className="container flex items-center justify-between py-3 relative">
          <div className="absolute bottom-0 right-0 w-0 h-0 border-l-[40px] border-l-[#FFD015] border-b-[8px] border-b-transparent" />
          <Link href="/" className="flex items-center gap-3">
            <img src={LOGO_URL} alt="CPlus TV" className="h-12 w-12 object-contain" />
            <div>
              <h1 className="text-2xl font-black leading-tight text-[#222590]">CPlus <span className="text-[#c9a200]">TV</span></h1>
              <p className="text-[10px] text-gray-400 font-bold">قناة سي بلس الفضائية</p>
            </div>
          </Link>
          <nav className="flex items-center gap-1 md:gap-2 text-xs font-black">
            <Link href="/programs" className="px-3 py-2 hover:bg-gray-50 transition-colors text-gray-600 hover:text-[#222590]">البرامج</Link>
            <Link href="/academy" className="hidden md:block px-3 py-2 hover:bg-gray-50 transition-colors text-gray-600 hover:text-[#222590]">الأكاديمية</Link>
            <Link href="/about" className="px-3 py-2 hover:bg-gray-50 transition-colors text-gray-600 hover:text-[#222590]">من نحن</Link>
          </nav>
        </div>
        {/* Breaking ticker */}
        <div className="container flex items-center gap-3 pb-3">
          <div className="shrink-0 flex items-center gap-2 bg-red-600 text-white px-3 py-1.5 text-[10px] font-black" style={SLANT}>
            عاجل
          </div>
          <div className="overflow-hidden flex-1 border-b-2 border-[#222590]">
            <div className="animate-marquee flex gap-12 whitespace-nowrap py-1.5">
              {(breaking.length > 0 ? breaking.map((b: any) => b.text) : ["بث مباشر: قناة سي بلس تغطي أحدث التطورات السياسية والأمنية في العراق والمنطقة"]).map((t: string, i: number) => (
                <span key={i} className="text-sm font-bold">{t}</span>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Hero broadcast */}
      <section id="live" className="bg-gradient-to-b from-[#222590] to-[#1a1d5a] text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(255,208,21,0.3) 20px, rgba(255,208,21,0.3) 21px)" }} />
        <div className="container relative py-12">
          <div className="grid lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-1 h-6 bg-[#FFD015]" />
                <h2 className="text-2xl font-black">شاهد البث المباشر</h2>
              </div>
              <div className="relative rounded-sm overflow-hidden border-4 border-[#FFD015] shadow-2xl aspect-video bg-black">
                {isLive && liveStreamId ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${extractVideoId(liveStreamId)}?autoplay=0`}
                    className="absolute inset-0 w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    title="البث المباشر"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#0f1130]">
                    <div className="w-20 h-20 rounded-sm border-2 border-[#FFD015] flex items-center justify-center">
                      <Radio className="w-8 h-8 text-[#FFD015]" />
                    </div>
                    <p className="text-white/50 text-sm font-bold">لا يوجد بث مباشر حاليًا</p>
                  </div>
                )}
              </div>
              {nextStreamAt && !isLive && (
                <div className="mt-4 flex items-center gap-2 text-xs text-[#FFD015] font-black">
                  <Clock className="w-4 h-4" /> البث القادم المتوقع: {nextStreamAt}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <div className="bg-white text-gray-900 rounded-sm border-r-4 border-[#FFD015] p-5 shadow-lg">
                <div className="flex items-center gap-2 text-[#222590] text-xs font-black mb-3">
                  <Newspaper className="w-4 h-4" /> أخبار تلقائية
                </div>
                {AUTO_NEWS.slice(0, 6).map((t, i) => (
                  <div key={i} className="flex items-start gap-2 py-1.5 text-xs font-medium text-gray-600 border-b border-gray-100 last:border-0">
                    <span className="text-[#FFD015] font-black">■</span> {t}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top ads */}
      {ads.top.length > 0 && (
        <div className="bg-white border-b border-gray-100">
          <div className="container py-3 flex flex-wrap justify-center gap-3">
            {ads.top.map((ad: any) => (
              <a key={ad.id} href={ad.linkUrl || "#"} target="_blank" rel="noopener noreferrer" className="max-h-24 rounded-sm overflow-hidden">
                {ad.imageUrl ? <img src={ad.imageUrl} alt={ad.title} className="h-24 w-auto object-contain" loading="lazy" /> :
                  <span className="px-6 py-3 bg-gray-200 rounded-sm text-xs font-bold text-gray-500">{ad.title}</span>}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Most watched bar */}
      <div className="bg-[#0f1130] text-white overflow-hidden">
        <div className="container flex items-center gap-4 py-2.5">
          <span className="shrink-0 flex items-center gap-1.5 text-[10px] font-black text-[#FFD015]">
            <TrendingUp className="w-3.5 h-3.5" /> الأكثر مشاهدة
          </span>
          <div className="overflow-hidden flex-1">
            <div className="animate-marquee flex gap-10 whitespace-nowrap">
              {videos.slice(0, 5).map((v: any, i: number) => (
                <a key={v.id} href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer" className="text-xs font-bold hover:text-[#FFD015]">
                  {i + 1}. {v.title}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Programs */}
      <section className="container py-14">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-1.5 h-8 bg-[#FFD015]" />
          <h2 className="text-2xl font-black text-[#222590]">برامج القناة</h2>
          {selectedProgram && (
            <button onClick={() => setSelectedProgram(null)} className="text-xs font-black text-[#c9a200] flex items-center gap-1 mr-auto">
              العودة للبرامج <ExternalLink className="w-3.5 h-3.5 rotate-180" />
            </button>
          )}
        </div>
        {selectedProgram ? (
          <div className="bg-white rounded-sm shadow-md p-6 border-t-4 border-[#222590]">
            <h3 className="text-xl font-black mb-4 text-[#222590]">{selectedProgram.title}</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {selectedProgram.episodes.map((ep: any) => (
                <a key={ep.id} href={`https://www.youtube.com/watch?v=${ep.youtubeId}`} target="_blank" rel="noopener noreferrer"
                  className="group bg-gray-50 rounded-sm overflow-hidden border border-gray-100 hover:border-[#222590] transition-colors">
                  <div className="relative aspect-video">
                    <img src={`https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`} alt={ep.title} loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  </div>
                  <div className="p-3 text-xs font-bold">{ep.title}</div>
                </a>
              ))}
            </div>
          </div>
        ) : programs.length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm bg-white rounded-sm">لا توجد برامج بعد</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(programs as any[]).map((p, i) => (
              <motion.button key={p.id} onClick={() => setSelectedProgram(p)}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border-t-4 border-[#222590]">
                <div className="relative aspect-video overflow-hidden">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  ) : (
                    <div className="w-full h-full bg-[#222590]/10 flex items-center justify-center"><BookOpen className="w-10 h-10 text-[#222590]/30" /></div>
                  )}
                  <div className="absolute top-3 right-3 px-2.5 py-1 bg-[#FFD015] text-[#0f1130] text-[10px] font-black">{p.episodes.length} حلقة</div>
                </div>
                <div className="p-4">
                  <h3 className="font-black text-[#222590]">{p.title}</h3>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{p.description}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* Videos */}
      <section className="bg-white py-14 border-y border-gray-100">
        <div className="container">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-1.5 h-8 bg-[#FFD015]" />
            <h2 className="text-2xl font-black text-[#222590]">فيديوهات القناة</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {videos.slice(0, 6).map((v: any, i: number) => (
              <motion.a key={v.id} href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer"
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: (i % 3) * 0.08 }}
                className="group bg-gray-50 rounded-sm overflow-hidden hover:shadow-xl transition-all duration-300">
                <div className="relative aspect-video overflow-hidden">
                  <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt={v.title} loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute top-0 right-0 w-0 h-0 border-l-[40px] border-l-[#FFD015] border-t-[40px] border-t-transparent" />
                  <Play className="absolute inset-0 m-auto w-12 h-12 text-white drop-shadow-lg" />
                </div>
                <div className="p-4">
                  <span className="px-2 py-0.5 bg-[#222590] text-white text-[10px] font-black">{v.category}</span>
                  <h3 className="font-black text-sm text-gray-800 line-clamp-2 mt-2">{v.title}</h3>
                </div>
              </motion.a>
            ))}
            {videos.length === 0 && <div className="col-span-full text-center py-12 text-gray-400 text-sm">لا توجد فيديوهات بعد</div>}
          </div>
        </div>
      </section>

      {/* News */}
      <section className="container py-14">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-1.5 h-8 bg-[#FFD015]" />
          <h2 className="text-2xl font-black text-[#222590]">آخر الأخبار</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {news.slice(0, 6).map((n: any, i: number) => (
            <motion.button key={n.id} onClick={() => (window.location.href = `/news/${n.id}`)}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.4, delay: (i % 3) * 0.08 }}
              className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border-b-4 border-[#222590]">
              <div className="relative aspect-[16/9] overflow-hidden">
                {n.imageUrl ? <img src={n.imageUrl} alt={n.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                  <div className="w-full h-full bg-[#222590]/10" />}
              </div>
              <div className="p-4">
                <span className="text-[10px] font-black text-[#c9a200]">{n.category}</span>
                <h3 className="font-black text-sm line-clamp-2 mt-1 text-gray-800">{n.title}</h3>
                <p className="text-xs text-gray-500 line-clamp-2 mt-1">{n.description}</p>
              </div>
            </motion.button>
          ))}
          {news.length === 0 && <div className="col-span-full text-center py-12 text-gray-400 text-sm bg-white rounded-sm">لا توجد أخبار بعد</div>}
        </div>
      </section>

      {/* Academy */}
      <section className="bg-[#f0f1f8] py-14 border-t border-gray-200">
        <div className="container">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-1.5 h-8 bg-[#FFD015]" />
            <h2 className="text-2xl font-black text-[#222590]">أكاديمية صناع المحتوى</h2>
          </div>
          {selectedCourse ? (
            <div className="bg-white rounded-sm shadow-md p-6 border-t-4 border-[#222590]">
              <h3 className="text-xl font-black mb-4 text-[#222590]">{selectedCourse.title}</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {selectedCourse.lessons.map((l: any) => (
                  <a key={l.id} href={`https://www.youtube.com/watch?v=${l.youtubeId}`} target="_blank" rel="noopener noreferrer"
                    className="group bg-gray-50 rounded-sm overflow-hidden border border-gray-100">
                    <div className="relative aspect-video">
                      <img src={`https://i.ytimg.com/vi/${l.youtubeId}/hqdefault.jpg`} alt={l.title} loading="lazy" className="w-full h-full object-cover" />
                    </div>
                    <div className="p-3 text-xs font-bold">{l.title}</div>
                  </a>
                ))}
              </div>
              <button onClick={() => setSelectedCourse(null)} className="mt-4 text-xs font-black text-[#c9a200]">العودة للأكاديمية</button>
            </div>
          ) : courses.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-sm bg-white rounded-sm">لا توجد دورات بعد</div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {(courses as any[]).map((c, i) => (
                <motion.button key={c.id} onClick={() => setSelectedCourse(c)}
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.08 }}
                  className="group text-right bg-white rounded-sm overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border-t-4 border-[#222590]">
                  <div className="relative aspect-video overflow-hidden">
                    {c.imageUrl ? <img src={c.imageUrl} alt={c.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                      <div className="w-full h-full bg-[#222590]/10 flex items-center justify-center"><BookOpen className="w-10 h-10 text-[#222590]/30" /></div>}
                    <div className="absolute top-3 right-3 px-2.5 py-1 bg-[#FFD015] text-[#0f1130] text-[10px] font-black">{c.lessons.length} درس</div>
                  </div>
                  <div className="p-4">
                    <h3 className="font-black text-[#222590]">{c.title}</h3>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{c.description}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Social */}
      <section className="bg-[#222590] text-white py-14 relative overflow-hidden">
        <div className="container relative">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 bg-[#FFD015] text-[#0f1130] rounded-sm px-4 py-1.5 mb-3">
              <Zap className="w-3.5 h-3.5" />
              <span className="text-xs font-black">تابعنا على منصات التواصل</span>
            </div>
            <h2 className="text-3xl font-black">لمسة واحدة للبقاء معنا</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-2xl mx-auto">
            {SOCIAL_LINKS.map((s, i) => (
              <motion.a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer"
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="group flex flex-col items-center gap-3 p-6 bg-white/10 rounded-sm hover:bg-[#FFD015] hover:text-[#0f1130] transition-all duration-300">
                <div className="w-14 h-14 rounded-sm bg-white/10 group-hover:bg-white/20 flex items-center justify-center transition-colors">
                  {SOCIAL_ICONS[s.icon] ? SOCIAL_ICONS[s.icon]({ className: "w-7 h-7" }) : <ExternalLink className="w-7 h-7" />}
                </div>
                <span className="font-black text-sm">{s.name}</span>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0f1130] text-white">
        <div className="container py-10 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={LOGO_URL} alt="CPlus TV" className="h-10 w-10 object-contain" />
            <div>
              <div className="font-black text-sm">CPlus TV</div>
              <div className="text-[10px] text-white/40">قناة سي بلس الفضائية — جميع الحقوق محفوظة</div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-white/50">
            <Link href="/about" className="hover:text-[#FFD015]">من نحن</Link>
            <Link href="/programs" className="hover:text-[#FFD015]">البرامج</Link>
            <a href={`tel:${CONTACT_PHONE}`} className="hover:text-[#FFD015]">{CONTACT_PHONE}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
