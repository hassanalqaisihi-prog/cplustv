/**
 * قالب تجريبي A — "غرفة الأخبار" (News Room Premium Dark)
 * تصميم داكن فاخر: خلفية سوداء، بطاقات زجاجية، هيدر شفاف متدرج، Hero بث كبير،
 * خطوط ذهبية على داكن، حركات دخول سلسة.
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
  Flame,
  Play,
  Eye,
  Sparkles,
  ChevronLeft,
  ExternalLink,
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

export default function TemplateA() {
  const { isLive, liveStreamId, nextStreamAt, videos, news, breaking, programs, courses, ads } = useSiteData();
  const [selectedProgram, setSelectedProgram] = useState<any>(null);
  const [selectedCourse, setSelectedCourse] = useState<any>(null);

  return (
    <div dir="rtl" className="cplus-spatial min-h-screen bg-[#05060c] text-white font-[Cairo]">
      {/* Ticker */}
      <div className="bg-[#0f1130] border-b border-[#FFD015]/30 overflow-hidden py-2">
        <div className="container flex items-center gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
            <span className="text-xs font-black text-[#FFD015]">عاجل</span>
          </div>
          <div className="overflow-hidden flex-1">
            <div className="animate-marquee flex gap-12 whitespace-nowrap">
              {(breaking.length > 0 ? breaking.map((b: any) => b.text) : ["بث مباشر: قناة سي بلس الفضائية"]).map((t: string, i: number) => (
                <span key={i} className="text-sm font-medium">{t}</span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <Phone className="w-3 h-3 text-[#FFD015]" />
            <a href={`tel:${CONTACT_PHONE}`} className="text-[#FFD015] font-bold">{CONTACT_PHONE}</a>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#05060c]/80 border-b border-white/5">
        <div className="container flex items-center justify-between py-3">
          <Link href="/" className="flex items-center gap-3">
            <img src={LOGO_URL} alt="CPlus TV" className="h-12 w-12 object-contain" />
            <div>
              <h1 className="text-xl font-black leading-tight">CPlus <span className="text-[#FFD015]">TV</span></h1>
              <p className="text-[10px] text-white/50">قناة سي بلس الفضائية</p>
            </div>
          </Link>
          <nav className="flex items-center gap-2 md:gap-3 text-xs font-bold">
            <Link href="/programs" className="px-3 py-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/5 transition-colors">برامج</Link>
            <Link href="/academy" className="hidden md:block px-3 py-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/5 transition-colors">الأكاديمية</Link>
            <Link href="/about" className="px-3 py-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/5 transition-colors">من نحن</Link>
            {isLive && (
              <a href="#live" className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600 text-white">
                <Radio className="w-3 h-3" /> مباشر
              </a>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Broadcast */}
      <section id="live" className="relative border-b border-white/5">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,37,144,0.35),transparent_60%)]" />
        <div className="container relative py-12">
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <div className="flex items-center gap-2 mb-4">
                {isLive ? (
                  <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-red-600 text-[10px] font-black">
                    <Radio className="w-3 h-3 animate-pulse" /> بث مباشر الآن
                  </span>
                ) : (
                  <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[10px] font-bold text-white/70">
                    <Clock className="w-3 h-3" /> غير متصل حاليًا
                  </span>
                )}
              </div>
              <div className="relative rounded-3xl overflow-hidden border border-white/10 shadow-2xl shadow-[#222590]/40 aspect-video bg-black">
                {isLive && liveStreamId ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${extractVideoId(liveStreamId)}?autoplay=0`}
                    className="absolute inset-0 w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    title="البث المباشر"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#0a0c1f] to-[#05060c]">
                    <div className="w-20 h-20 rounded-full border border-white/10 flex items-center justify-center">
                      <Radio className="w-8 h-8 text-white/30" />
                    </div>
                    <p className="text-white/50 text-sm">لا يوجد بث مباشر حاليًا</p>
                  </div>
                )}
              </div>
              {nextStreamAt && !isLive && (
                <div className="mt-4 flex items-center gap-2 text-xs text-[#FFD015] font-bold">
                  <Clock className="w-4 h-4" />
                  البث القادم المتوقع: {nextStreamAt}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
                <div className="flex items-center gap-2 text-[#FFD015] text-xs font-black mb-2">
                  <Newspaper className="w-4 h-4" /> شريط أخبار تلقائي
                </div>
                {AUTO_NEWS.slice(0, 5).map((t, i) => (
                  <div key={i} className="flex items-start gap-2 py-1.5 text-xs text-white/80 border-b border-white/5 last:border-0">
                    <span className="text-[#FFD015] font-black">•</span> {t}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                  <div className="text-2xl font-black text-[#FFD015]">{videos.length}</div>
                  <div className="text-[10px] text-white/50">فيديو منشور</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                  <div className="text-2xl font-black text-[#FFD015]">{news.length}</div>
                  <div className="text-[10px] text-white/50">خبر جديد</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* News Marquee */}
      {news.length > 0 && (
        <div className="bg-[#FFD015]/10 border-b border-[#FFD015]/20 overflow-hidden py-2.5">
          <div className="animate-marquee flex gap-10 whitespace-nowrap container">
            {news.map((n: any, i: number) => (
              <Link key={n.id} href={`/news/${n.id}`} className="text-xs font-bold text-[#FFD015] hover:underline">
                {i + 1}. {n.title}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Top ads */}
      {ads.top.length > 0 && (
        <div className="container pt-8">
          <div className="flex flex-wrap justify-center gap-3">
            {ads.top.map((ad: any) => (
              <a key={ad.id} href={ad.linkUrl || "#"} target="_blank" rel="noopener noreferrer" className="max-h-24 rounded-xl overflow-hidden">
                {ad.imageUrl ? <img src={ad.imageUrl} alt={ad.title} className="h-24 w-auto object-contain" loading="lazy" /> :
                  <span className="px-6 py-3 bg-white/10 rounded-xl text-xs font-bold">{ad.title}</span>}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Programs */}
      <section className="container py-14">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-1 h-8 bg-[#FFD015] rounded-full" />
            <h2 className="text-2xl font-black">برامج القناة</h2>
          </div>
          {selectedProgram && (
            <button onClick={() => setSelectedProgram(null)} className="text-xs font-bold text-[#FFD015] flex items-center gap-1">
              العودة للبرامج <ChevronLeft className="w-4 h-4 rotate-180" />
            </button>
          )}
        </div>
        {selectedProgram ? (
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <h3 className="text-xl font-black mb-4 text-[#FFD015]">{selectedProgram.title}</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {selectedProgram.episodes.map((ep: any) => (
                <a key={ep.id} href={`https://www.youtube.com/watch?v=${ep.youtubeId}`} target="_blank" rel="noopener noreferrer"
                  className="group rounded-2xl overflow-hidden border border-white/10 bg-black/40 hover:border-[#FFD015]/40 transition-colors">
                  <div className="relative aspect-video">
                    <img src={`https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`} alt={ep.title} loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    <Play className="absolute inset-0 m-auto w-10 h-10 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <div className="p-3 text-xs font-bold">{ep.title}</div>
                </a>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {programs.length === 0 ? (
              <div className="col-span-full text-center py-12 text-white/40 text-sm">لا توجد برامج بعد</div>
            ) : (
              (programs as any[]).map((p, i) => (
                <motion.button key={p.id} onClick={() => setSelectedProgram(p)}
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.08 }}
                  className="group text-right rounded-3xl overflow-hidden border border-white/10 bg-gradient-to-b from-white/[0.07] to-transparent hover:border-[#FFD015]/40 transition-all duration-300">
                  <div className="relative aspect-video overflow-hidden">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    ) : (
                      <div className="w-full h-full bg-[#151838] flex items-center justify-center"><BookOpen className="w-10 h-10 text-white/20" /></div>
                    )}
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#FFD015] text-[#0f1130] text-[10px] font-black">{p.episodes.length} حلقة</div>
                  </div>
                  <div className="p-4">
                    <h3 className="font-black">{p.title}</h3>
                    <p className="text-xs text-white/50 mt-1 line-clamp-2">{p.description}</p>
                  </div>
                </motion.button>
              ))
            )}
          </div>
        )}
      </section>

      {/* Videos */}
      <section className="container py-14 border-t border-white/5">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-1 h-8 bg-[#FFD015] rounded-full" />
          <h2 className="text-2xl font-black">فيديوهات القناة</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.slice(0, 6).map((v: any, i: number) => (
            <motion.a key={v.id} href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noopener noreferrer"
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.4, delay: (i % 3) * 0.08 }}
              className="group rounded-3xl overflow-hidden border border-white/10 bg-white/[0.04] hover:border-[#FFD015]/40 hover:bg-white/[0.07] transition-all duration-300">
              <div className="relative aspect-video overflow-hidden">
                <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt={v.title} loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors" />
                <Play className="absolute inset-0 m-auto w-12 h-12 text-white drop-shadow-lg opacity-90" />
              </div>
              <div className="p-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#222590]/60 text-[10px] font-bold text-white/80">{v.category}</span>
                </div>
                <h3 className="font-black text-sm line-clamp-2">{v.title}</h3>
              </div>
            </motion.a>
          ))}
          {videos.length === 0 && <div className="col-span-full text-center py-12 text-white/40 text-sm">لا توجد فيديوهات بعد</div>}
        </div>
      </section>

      {/* News */}
      <section className="container py-14 border-t border-white/5">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-1 h-8 bg-[#FFD015] rounded-full" />
          <h2 className="text-2xl font-black">آخر الأخبار</h2>
        </div>
        <div className="grid lg:grid-cols-2 gap-5">
          {news.slice(0, 6).map((n: any, i: number) => (
            <motion.button key={n.id} onClick={() => (window.location.href = `/news/${n.id}`)}
              initial={{ opacity: 0, x: i % 2 === 0 ? -20 : 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.4 }}
              className="group flex gap-4 text-right rounded-3xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.07] p-4 transition-all">
              <div className="shrink-0 w-28 h-28 rounded-2xl overflow-hidden">
                {n.imageUrl ? <img src={n.imageUrl} alt={n.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                  <div className="w-full h-full bg-[#151838]" />}
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#FFD015]">{n.category}</span>
                <h3 className="font-black text-sm line-clamp-2 mt-1">{n.title}</h3>
                <p className="text-xs text-white/50 line-clamp-2 mt-1">{n.description}</p>
              </div>
            </motion.button>
          ))}
          {news.length === 0 && <div className="col-span-full text-center py-12 text-white/40 text-sm">لا توجد أخبار بعد</div>}
        </div>
      </section>

      {/* Academy */}
      <section className="container py-14 border-t border-white/5">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-1 h-8 bg-[#FFD015] rounded-full" />
          <h2 className="text-2xl font-black">أكاديمية صناع المحتوى</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {selectedCourse ? (
            <div className="sm:col-span-2 lg:col-span-3 rounded-3xl border border-white/10 bg-white/5 p-6">
              <h3 className="text-xl font-black mb-4 text-[#FFD015]">{selectedCourse.title}</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {selectedCourse.lessons.map((l: any) => (
                  <a key={l.id} href={`https://www.youtube.com/watch?v=${l.youtubeId}`} target="_blank" rel="noopener noreferrer"
                    className="group rounded-2xl overflow-hidden border border-white/10 bg-black/40">
                    <div className="relative aspect-video">
                      <img src={`https://i.ytimg.com/vi/${l.youtubeId}/hqdefault.jpg`} alt={l.title} loading="lazy" className="w-full h-full object-cover" />
                    </div>
                    <div className="p-3 text-xs font-bold">{l.title}</div>
                  </a>
                ))}
              </div>
              <button onClick={() => setSelectedCourse(null)} className="mt-4 text-xs font-bold text-[#FFD015]">العودة للأكاديمية</button>
            </div>
          ) : courses.length === 0 ? (
            <div className="col-span-full text-center py-12 text-white/40 text-sm">لا توجد دورات بعد</div>
          ) : (
            (courses as any[]).map((c, i) => (
              <motion.button key={c.id} onClick={() => setSelectedCourse(c)}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="group text-right rounded-3xl overflow-hidden border border-white/10 bg-gradient-to-b from-white/[0.07] to-transparent hover:border-[#FFD015]/40 transition-all">
                <div className="relative aspect-video overflow-hidden">
                  {c.imageUrl ? <img src={c.imageUrl} alt={c.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> :
                    <div className="w-full h-full bg-[#151838] flex items-center justify-center"><BookOpen className="w-10 h-10 text-white/20" /></div>}
                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#FFD015] text-[#0f1130] text-[10px] font-black">{c.lessons.length} درس</div>
                </div>
                <div className="p-4">
                  <h3 className="font-black">{c.title}</h3>
                  <p className="text-xs text-white/50 mt-1 line-clamp-2">{c.description}</p>
                </div>
              </motion.button>
            ))
          )}
        </div>
      </section>

      {/* Social */}
      <section className="container py-14 border-t border-white/5">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 bg-[#FFD015]/10 rounded-full px-4 py-1.5 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-[#FFD015]" />
            <span className="text-xs font-bold text-[#FFD015]">تابعنا على منصات التواصل</span>
          </div>
          <h2 className="text-3xl font-black">لمسة واحدة للبقاء معنا</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-2xl mx-auto">
          {SOCIAL_LINKS.map((s, i) => (
            <motion.a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer"
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="group flex flex-col items-center gap-3 p-6 rounded-3xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-[#FFD015]/40 transition-all duration-300">
              <div className="w-14 h-14 rounded-2xl bg-white/10 group-hover:bg-[#FFD015] group-hover:text-[#0f1130] flex items-center justify-center transition-colors text-white group-hover:text-[#0f1130]">
                {SOCIAL_ICONS[s.icon] ? SOCIAL_ICONS[s.icon]({ className: "w-7 h-7" }) : ExternalLink({ className: "w-7 h-7" })}
              </div>
              <span className="font-bold text-sm">{s.name}</span>
            </motion.a>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 mt-8">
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
