import MobileNavMenu from "@/components/MobileNavMenu";
/**
 * CPlus TV - صفحة "من نحن"
 * تصميم موحد مع بقية الموقع: RTL، خط Cairo، ألوان #222590 (أزرق) و #FFD015 (ذهبي)
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio,
  Eye,
  Target,
  Users,
  ShieldCheck,
  Award,
  Youtube,
  Facebook,
  Phone,
  Send,
  MapPin,
  ArrowRight,
  HeartHandshake,
  Newspaper,
  Video,
  Clock,
  Globe,
  Megaphone,
  Scale,
  MessageSquareQuote,
} from "lucide-react";
import { ThemeProvider, useTheme } from "@/contexts/ThemeContext";
import { toast } from "sonner";

const LOGO_URL = "/media/logo_60536596.webp";
const CONTACT_PHONE = "07770211173";

const socialLinks = [
  { name: "يوتيوب", url: "https://www.youtube.com/@cplus_tv/streams", icon: Youtube, color: "bg-red-600 hover:bg-red-700" },
  { name: "فيسبوك", url: "https://www.facebook.com/cplustv1", icon: Facebook, color: "bg-blue-600 hover:bg-blue-700" },
  { name: "تيك توك", url: "https://www.tiktok.com/@cplus_tv", icon: Video, color: "bg-black hover:bg-neutral-800" },
  { name: "إنستغرام", url: "https://www.instagram.com/cplus_tv/", icon: MessageSquareQuote, color: "bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400" },
  { name: "تليغرام", url: "https://t.me/hassan_clos", icon: Send, color: "bg-sky-500 hover:bg-sky-600" },
];

function AboutPage() {
  const { theme, toggleTheme } = useTheme();
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    const onScroll = () => setShowScrollTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // SEO meta tags for the About page
  useEffect(() => {
    const title = "من نحن | CPlus TV - قناة سي بلس الفضائية";
    const desc =
      "تعرف على قناة سي بلس الفضائية (CPlus TV) العراقية: قناة إخبارية فضائية تنقل الحدث العراقي والعربي والدولي بمصداقية ومهنية، مع بث مباشر على مدار الساعة وأخبار عاجلة لحظة بلحظة وبرامج حوارية منوعة.";
    const canonical =
      typeof window !== "undefined"
        ? window.location.origin + window.location.pathname
        : "/about";

    document.title = title;

    const setMeta = (selector: string, content: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        const m = selector.match(/meta\[([\w-]+)="([^"]+)"\]/);
        if (!m) return;
        el = document.createElement("meta");
        el.setAttribute(m[1], m[2]);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta('meta[property="og:title"]', "من نحن | CPlus TV - قناة سي بلس الفضائية");
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:url"]', canonical);
    setMeta('meta[property="og:type"]', "website");
    setMeta('meta[property="og:image"]', LOGO_URL);
    setMeta('meta[name="description"]', desc);
    setMeta('meta[name="twitter:card"]', "summary_large_image");
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', desc);

    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = canonical;

    let script = document.getElementById("about-jsonld") as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = "about-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "CPlus TV - قناة سي بلس الفضائية",
      description: desc,
      logo: window.location.origin + LOGO_URL,
      url: window.location.origin,
      telephone: CONTACT_PHONE,
      sameAs: [
        "https://www.youtube.com/@cplus_tv/streams",
        "https://www.facebook.com/cplustv1",
        "https://www.tiktok.com/@cplus_tv",
        "https://www.instagram.com/cplus_tv/",
        "https://t.me/hassan_clos",
      ],
    });

    return () => {
      document.title = "CPlus TV - قناة سي بلس الفضائية";
      const scriptEl = document.getElementById("about-jsonld");
      if (scriptEl) scriptEl.remove();
    };
  }, []);

  const fadeUp = {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-80px" },
    transition: { duration: 0.6 } as const,
  };

  return (
    <div dir="rtl" className="cplus-spatial min-h-screen bg-[#0a0b24] text-white" style={{ fontFamily: "'Cairo', sans-serif" }}>
      {/* Top bar */}
      <header className="bg-gradient-to-l from-[#222590] to-[#1a1d5a] shadow-xl shadow-[#222590]/20 sticky top-0 z-50">
        <div className="container">
          <div className="flex items-center justify-between py-4">
            <Link href="/" className="flex items-center gap-4">
              <div className="relative">
                <img src={LOGO_URL} alt="CPlus TV" className="h-14 w-14 object-contain" />
                <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center border-2 border-white">
                  <Radio className="w-3 h-3 text-white" />
                </div>
              </div>
              <div className="flex flex-col">
                <h1 className="text-xl font-black tracking-tight leading-tight">
                  CPlus <span className="text-[#FFD015]">TV</span>
                </h1>
                <p className="text-xs text-white/70">قناة سي بلس الفضائية</p>
              </div>
            </Link>
            <div className="flex items-center gap-3">
              <Link
                href="/lamma"
                className="hidden md:flex items-center gap-2 text-xs font-black text-[#FFD015] transition-all duration-200 bg-[#FFD015]/10 hover:bg-[#FFD015]/25 px-3 py-1.5 rounded-lg border border-[#FFD015]/40 shadow-[0_0_16px_#FFD01530] hover:scale-[1.03]"
              >
                <Users className="w-3.5 h-3.5" />
                لمة
              </Link>
              <Link
                href="/"
                className="flex items-center gap-2 text-xs text-white/80 hover:text-[#FFD015] transition-colors bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/10"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                الرئيسية
              </Link>
              <MobileNavMenu />
              <Link
                href="/admin"
                className="hidden md:flex items-center gap-2 text-xs text-white/60 hover:text-[#FFD015] transition-colors bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/10"
              >
                لوحة التحكم
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative bg-gradient-to-b from-[#0f1130] to-[#222590] py-16 overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-0 right-0 w-96 h-96 bg-[#FFD015] rounded-full blur-[120px]" />
            <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#222590] rounded-full blur-[120px]" />
          </div>
          <div className="container relative z-10 text-center">
            <motion.div {...fadeUp}>
              <div className="inline-flex items-center gap-2 bg-[#FFD015]/10 border border-[#FFD015]/30 rounded-full px-4 py-1.5 mb-6">
                <Megaphone className="w-4 h-4 text-[#FFD015]" />
                <span className="text-xs text-[#FFD015] font-bold">تعريف بالقناة</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-black mb-4">
                من <span className="text-[#FFD015]">نحن</span>
              </h2>
              <p className="text-white/70 max-w-2xl mx-auto text-lg leading-relaxed">
                قناة سي بلس الفضائية (CPlus TV) — صوت إخباري عراقي يبث الحقيقة كما هي، على مدار الساعة
                ومن قلب الحدث.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Introduction */}
        <section className="py-16 bg-[#0a0b24]">
          <div className="container">
            <div className="grid md:grid-cols-2 gap-10 items-center">
              <motion.div {...fadeUp}>
                <h3 className="text-3xl font-black mb-6 flex items-center gap-3">
                  <Newspaper className="w-8 h-8 text-[#FFD015]" />
                  نبذة عن القناة
                </h3>
                <p className="text-white/70 leading-loose mb-4 text-justify">
                  قناة سي بلس الفضائية هي قناة إخبارية فضائية عراقية تنطلق من قلب بغداد لتحمل معها
                  رسالة إعلامية واضحة: نقل الحدث كما هو، بلا تزييف ولا مبالغة. نقدم لجمهورنا تغطية
                  شاملة ومستمرة لأهم الأخبار المحلية والعربية والدولية، عبر بث مباشر يُتابعه
                  المشاهدون من مختلف أنحاء العالم.
                </p>
                <p className="text-white/70 leading-loose mb-4 text-justify">
                  نؤمن بأن الإعلام الملتزم هو صمام الأمان للمجتمع، لذلك نحرص على دقة المعلومة وسرعة
                  النقل ومهنية العرض. فريقنا التحريري يعمل على مدار الساعة لرصد الأحداث وتحليلها
                  وإيصالها إلى المشاهدين بأسلوب مهني وموضوعي.
                </p>
                <p className="text-white/70 leading-loose text-justify">
                  ومنذ انطلاقها، نجحت القناة في بناء قاعدة مشاهدين واسعة عبر مختلف المنصات، بدءًا من
                  البث المباشر على يوتيوب، وصولًا إلى حضورها الفاعل على فيسبوك وتيك توك وإنستغرام
                  وتليغرام، حيث نتفاعل مع جمهورنا ونستمع إلى آرائهم وملاحظاتهم باستمرار.
                </p>
              </motion.div>
              <motion.div {...fadeUp} className="relative">
                <div className="rounded-2xl bg-gradient-to-br from-[#222590] to-[#1a1d5a] border border-[#FFD015]/20 p-8 shadow-2xl shadow-[#222590]/30">
                  <img src={LOGO_URL} alt="شعار قناة سي بلس" className="w-40 h-40 mx-auto object-contain mb-6" />
                  <div className="text-center">
                    <h4 className="text-2xl font-black mb-1">
                      CPlus <span className="text-[#FFD015]">TV</span>
                    </h4>
                    <p className="text-white/60 text-sm mb-6">قناة سي بلس الفضائية</p>
                    <div className="flex items-center justify-center gap-3 flex-wrap">
                      {socialLinks.map((s) => (
                        <a
                          key={s.name}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`w-11 h-11 rounded-full ${s.color} flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-lg`}
                          title={s.name}
                        >
                          <s.icon className="w-5 h-5 text-white" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Vision / Mission */}
        <section className="py-16 bg-gradient-to-b from-[#111338] to-[#0a0b24]">
          <div className="container">
            <div className="grid md:grid-cols-2 gap-6">
              <motion.div {...fadeUp} className="rounded-2xl bg-[#161840] border border-white/5 p-8 shadow-xl hover:border-[#FFD015]/30 transition-colors">
                <div className="w-14 h-14 rounded-xl bg-[#FFD015]/10 flex items-center justify-center mb-5">
                  <Eye className="w-7 h-7 text-[#FFD015]" />
                </div>
                <h3 className="text-2xl font-black mb-4">رؤيتنا</h3>
                <p className="text-white/70 leading-loose text-justify">
                  أن نكون القناة العراقية الرائدة إعلاميًا، المنارة الأولى في نقل الحقيقة وتحليل
                  الحدث، وأن نحقق حضورًا عربيًا ودوليًا متناميًا يحظى بثقة المشاهدين واحترام
                  مؤسسات الإعلام، عبر الالتزام بالصدق والدقة والمهنية في كل مادة نقدمها.
                </p>
              </motion.div>
              <motion.div {...fadeUp} className="rounded-2xl bg-[#161840] border border-white/5 p-8 shadow-xl hover:border-[#FFD015]/30 transition-colors">
                <div className="w-14 h-14 rounded-xl bg-[#FFD015]/10 flex items-center justify-center mb-5">
                  <Target className="w-7 h-7 text-[#FFD015]" />
                </div>
                <h3 className="text-2xl font-black mb-4">رسالتنا</h3>
                <p className="text-white/70 leading-loose text-justify">
                  إيصال الخبر الموثوق إلى المشاهد أينما كان، بأسرع وأدق وسيلة ممكنة، مع تغطية متوازنة
                  وشاملة للأحداث العراقية والعربية والعالمية، وتوفير محتوى إعلامي يحترم عقلية
                  الجمهور ويمكّنه من فهم ما يدور حوله بوضوح وموضوعية.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Values */}
        <section className="py-16 bg-[#0a0b24]">
          <div className="container">
            <motion.div {...fadeUp} className="text-center mb-12">
              <h3 className="text-3xl font-black mb-3 flex items-center justify-center gap-3">
                <HeartHandshake className="w-8 h-8 text-[#FFD015]" />
                قيمنا الأساسية
              </h3>
              <p className="text-white/60 max-w-xl mx-auto">المبادئ التي تحكم عملنا اليومي وعلاقتنا بجمهورنا</p>
            </motion.div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                { icon: ShieldCheck, title: "المصداقية", desc: "نتحقق من المعلومة قبل نشرها، ولا نعتمد إلا على المصادر الموثوقة، لأن ثقة المشاهد هي رأس مالنا الأول." },
                { icon: Clock, title: "السرعة مع الدقة", desc: "نفترض أن الخبر العاجل لا يفقد قيمته إن كان دقيقًا؛ نسابق الزمن مع الحفاظ على صحة الخبر وسياقه." },
                { icon: Scale, title: "الموضوعية والتوازن", desc: "نعرض الحدث من جميع زواياه، ونمنح جميع الأطراف فرصة التعبير، بعيدًا عن التحيز والميل." },
                { icon: Users, title: "خدمة الجمهور", desc: "المشاهد في صلب عملنا؛ نستمع لملاحظاته وتعليقاته ونشاركه الحوارات والبرامج المباشرة." },
                { icon: Globe, title: "الانفتاح والعالمية", desc: "نواكب التطورات الدولية وننقلها لجمهورنا العراقي، ونفتح نافذة للعالم على واقعنا المحلي." },
                { icon: Award, title: "الاحتراف المهني", desc: "نلتزم بمعايير العمل الإعلامي المحترف في التقديم والإخراج والتحليل والتحرير." },
              ].map((v, i) => (
                <motion.div
                  key={v.title}
                  {...fadeUp}
                  transition={{ duration: 0.6, delay: i * 0.08 }}
                  className="rounded-2xl bg-[#161840] border border-white/5 p-6 hover:border-[#FFD015]/30 transition-colors"
                >
                  <div className="w-12 h-12 rounded-lg bg-[#FFD015]/10 flex items-center justify-center mb-4">
                    <v.icon className="w-6 h-6 text-[#FFD015]" />
                  </div>
                  <h4 className="text-lg font-black mb-2">{v.title}</h4>
                  <p className="text-white/60 text-sm leading-relaxed">{v.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* What we offer */}
        <section className="py-16 bg-gradient-to-b from-[#111338] to-[#0a0b24]">
          <div className="container">
            <motion.div {...fadeUp} className="text-center mb-12">
              <h3 className="text-3xl font-black mb-3 flex items-center justify-center gap-3">
                <Award className="w-8 h-8 text-[#FFD015]" />
                ماذا نقدم لجمهورنا؟
              </h3>
            </motion.div>
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { icon: Radio, title: "بث مباشر على مدار الساعة", desc: "بث متواصل عبر يوتيوب يغطي الأحداث أولًا بأول، يمكن متابعته من أي مكان في العالم عبر الموقع أو قنواتنا." },
                { icon: Newspaper, title: "أخبار عاجلة لحظة بلحظة", desc: "شريط أخبار عاجلة متجدد على الموقع يعرض آخر التطورات فور صدورها، مع صفحة تفصيلية لكل خبر." },
                { icon: Video, title: "برامج وتقارير متنوعة", desc: "برامج حوارية وتغطيات خاصة وتقارير ميدانية تُعرض حلقاتها مباشرة داخل الموقع دون مغادرة الصفحة." },
                { icon: MessageSquareQuote, title: "تفاعل مباشر مع الجمهور", desc: "خانة تفاعلات بجانب البث المباشر تسمح للمشاهدين بالتعليق، ونرد على التعليقات ونثبّت الأهم منها." },
              ].map((f, i) => (
                <motion.div
                  key={f.title}
                  {...fadeUp}
                  transition={{ duration: 0.6, delay: i * 0.08 }}
                  className="flex gap-4 rounded-2xl bg-[#161840] border border-white/5 p-6"
                >
                  <div className="w-12 h-12 shrink-0 rounded-lg bg-[#222590]/60 flex items-center justify-center">
                    <f.icon className="w-6 h-6 text-[#FFD015]" />
                  </div>
                  <div>
                    <h4 className="text-lg font-black mb-2">{f.title}</h4>
                    <p className="text-white/60 text-sm leading-relaxed">{f.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact CTA */}
        <section className="py-16 bg-gradient-to-b from-[#222590] to-[#1a1d5a]">
          <div className="container text-center">
            <motion.div {...fadeUp}>
              <MapPin className="w-10 h-10 text-[#FFD015] mx-auto mb-4" />
              <h3 className="text-3xl font-black mb-3">تابعونا وتواصلوا معنا</h3>
              <p className="text-white/70 max-w-xl mx-auto mb-8 leading-relaxed">
                نفتخر بتواصلكم معنا عبر جميع منصات التواصل الاجتماعي، وللاستفسارات والملاحظات
                يمكنكم الاتصال أو إرسال رسالة عبر تليغرام.
              </p>
              <div className="flex items-center justify-center gap-3 flex-wrap mb-8">
                {socialLinks.map((s) => (
                  <a
                    key={s.name}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-12 h-12 rounded-full ${s.color} flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-lg`}
                    title={s.name}
                  >
                    <s.icon className="w-5 h-5 text-white" />
                  </a>
                ))}
              </div>
              <div className="flex items-center justify-center gap-4 flex-wrap">
                <a
                  href={`tel:${CONTACT_PHONE}`}
                  className="flex items-center gap-2 bg-[#FFD015] text-[#1a1d5a] font-black px-6 py-2.5 rounded-xl hover:bg-[#ffe14d] transition-colors shadow-lg"
                >
                  <Phone className="w-4 h-4" />
                  {CONTACT_PHONE}
                </a>
                <a
                  href="https://t.me/hassan_clos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 bg-white/10 border border-white/20 text-white font-bold px-6 py-2.5 rounded-xl hover:bg-white/20 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  راسلنا على تليغرام
                </a>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#07081a] py-8 border-t border-white/5">
        <div className="container text-center">
          <p className="text-xs text-white/30">
            © {new Date().getFullYear()} قناة سي بلس الفضائية CPlus TV. جميع الحقوق محفوظة.
          </p>
          <Link href="/" className="text-xs text-[#FFD015] hover:underline mt-1 inline-block">
            العودة إلى الرئيسية
          </Link>
        </div>
      </footer>

      {/* Back to top */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0 }}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="fixed bottom-6 left-6 w-11 h-11 rounded-full bg-[#FFD015] text-[#1a1d5a] flex items-center justify-center shadow-xl hover:scale-110 transition-transform z-50"
            title="العودة للأعلى"
          >
            <ArrowRight className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function About() {
  return (
    <ThemeProvider defaultTheme="dark">
      <AboutPage />
    </ThemeProvider>
  );
}
