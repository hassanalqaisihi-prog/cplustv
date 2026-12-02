import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, LifeBuoy, Search } from "lucide-react";

type Faq = { q: string; a: string; group: string };

const FAQS: Faq[] = [
  { group: "البث والمشاهدة", q: "كيف أشاهد البث المباشر؟", a: "افتح الصفحة الرئيسية أو /live؛ المشغّل يختار الجودة تلقائياً ويدعم ملء الشاشة والصورة داخل الصورة." },
  { group: "البث والمشاهدة", q: "أين أجد الحلقات السابقة؟", a: "من «أرشيف البرامج» تجد كل برنامج بمواسمه وحلقاته، ومن «اليوم على CPlus» تعرف مواعيد العرض." },
  { group: "البث والمشاهدة", q: "هل أستطيع تثبيت الموقع كتطبيق؟", a: "نعم. من قائمة المتصفح اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت»، وستتمكن من قراءة الأخبار المحفوظة دون اتصال." },
  { group: "حساب لمّة", q: "كيف أنشئ حساباً في لمّة؟", a: "من صفحة لمّة اضغط «إنشاء حساب» واختر اسم مستخدم بالإنجليزية وكلمة مرور من 6 أحرف على الأقل." },
  { group: "حساب لمّة", q: "نسيت كلمة المرور، ماذا أفعل؟", a: "من صفحة الدخول اختر استعادة الحساب واتبع الخطوات لتعيين كلمة مرور جديدة برمز الاستعادة." },
  { group: "حساب لمّة", q: "كيف أحصل على شارة التوثيق؟", a: "الشارات تُمنح حسب عدد المتابعين وبقرار الإدارة، والحساب الرسمي للقناة يحمل الشارة الذهبية." },
  { group: "حساب لمّة", q: "من يرى بريدي الإلكتروني؟", a: "أنت فقط. البريد لا يظهر في ملفك العام ولا لبقية الأعضاء." },
  { group: "النشر والتفاعل", q: "كيف أنشر أكثر من صورة في منشور واحد؟", a: "في نافذة «منشور جديد» أرفق صورة، ثم اضغط «صور أخرى» لإضافة حتى 9 صور إضافية." },
  { group: "النشر والتفاعل", q: "ما الفرق بين إعادة النشر والاقتباس؟", a: "إعادة النشر تعرض المنشور لمتابعيك كما هو، والاقتباس يضيف تعليقك فوقه. كلاهما من زر السهمين في أسفل المنشور." },
  { group: "النشر والتفاعل", q: "كيف أستخدم الوسوم والإشارات؟", a: "اكتب # قبل الكلمة لتصبح وسماً يظهر في الرائج، و@ قبل اسم المستخدم للإشارة إليه وإشعاره." },
  { group: "النشر والتفاعل", q: "كيف يُرتَّب موجز «لك»؟", a: "حسب حداثة المنشور وحجم التفاعل ومتابعتك لصاحبه ومجتمعاتك واهتماماتك. يظهر السبب فوق كل منشور، ويمكنك إيقاف إشارة الاهتمامات من «تحكّم في توصياتك»." },
  { group: "المجتمعات", q: "كيف أنشئ مجتمعاً؟", a: "من «المجتمعات» اضغط «مجتمع جديد»، واختر الاسم والتصنيف. يمكن لكل حساب إنشاء 5 مجتمعات كحد أقصى." },
  { group: "المجتمعات", q: "من يستطيع النشر في المجتمع؟", a: "الأعضاء المنضمّون فقط، والجميع يستطيع القراءة." },
  { group: "الخصوصية والأمان", q: "كيف أحظر مستخدماً؟", a: "من ملفه الشخصي اختر الحظر؛ لن ترى منشوراته ولن يستطيع مراسلتك، ولن يظهر لك في الموجز أو الاقتراحات." },
  { group: "الخصوصية والأمان", q: "كيف أبلّغ عن محتوى مخالف؟", a: "اضغط زر الإبلاغ في المنشور واكتب السبب؛ يصل البلاغ إلى إدارة لمّة للمراجعة." },
  { group: "الخصوصية والأمان", q: "كيف أتحكم في من يشير إليّ أو يرى قصصي؟", a: "من إعدادات ملفك الشخصي تجد خيارات خصوصية الإشارات والقصص وآخر ظهور." },
];

export default function Help() {
  const [q, setQ] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const term = q.trim().toLowerCase();
  const groups = useMemo(() => {
    const filtered = term ? FAQS.filter(f => f.q.toLowerCase().includes(term) || f.a.toLowerCase().includes(term)) : FAQS;
    const map = new Map<string, Faq[]>();
    for (const faq of filtered) map.set(faq.group, [...(map.get(faq.group) ?? []), faq]);
    return Array.from(map.entries());
  }, [term]);

  return (
    <main dir="rtl" className="cplus-spatial min-h-screen bg-[#0b0d2d] px-4 py-8 text-white sm:px-6 lg:py-12">
      <div className="mx-auto max-w-3xl">
        <a href="/" className="mb-8 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-bold text-white transition hover:border-[#FFD015]/60 hover:text-[#FFD015]">
          <ArrowRight className="h-4 w-4" aria-hidden="true" /> العودة إلى الرئيسية
        </a>
        <header className="rounded-3xl border border-[#FFD015]/25 bg-gradient-to-br from-[#222590] to-[#121545] p-7 shadow-2xl shadow-black/20 sm:p-10">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFD015] text-[#111548]">
            <LifeBuoy className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-[#FFD015]">CPlus TV</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">مركز المساعدة</h1>
          <p className="mt-4 max-w-2xl leading-8 text-white/75">إجابات سريعة عن البث، وحساب لمّة، والنشر، والمجتمعات، والخصوصية.</p>
          <div className="relative mt-6">
            <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/45" aria-hidden="true" />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              type="search"
              aria-label="ابحث في الأسئلة"
              placeholder="ابحث في الأسئلة..."
              className="w-full rounded-2xl border border-white/15 bg-black/25 py-3.5 pl-4 pr-12 text-white placeholder-white/40 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20"
            />
          </div>
        </header>

        {groups.length === 0 && (
          <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.035] p-8 text-center text-white/65">
            لا نتائج لـ «{q.trim()}». جرّب كلمة أخرى أو تواصل معنا من صفحة «من نحن».
          </p>
        )}

        {groups.map(([group, faqs]) => (
          <section key={group} className="mt-6">
            <h2 className="mb-3 text-sm font-black text-[#FFD015]">{group}</h2>
            <div className="space-y-2">
              {faqs.map(faq => {
                const key = `${group}:${faq.q}`;
                const open = openKey === key || term.length > 0;
                return (
                  <article key={key} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition hover:border-white/20">
                    <button
                      type="button"
                      onClick={() => setOpenKey(openKey === key ? null : key)}
                      aria-expanded={open}
                      className="flex w-full items-center justify-between gap-3 px-5 py-4 text-right font-black"
                    >
                      {faq.q}
                      <ChevronDown className={`h-5 w-5 shrink-0 text-white/50 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                    {open && <p className="border-t border-white/8 px-5 py-4 leading-8 text-white/70">{faq.a}</p>}
                  </article>
                );
              })}
            </div>
          </section>
        ))}

        <p className="mt-8 rounded-2xl border border-white/10 bg-black/15 p-5 text-sm leading-7 text-white/65">
          لم تجد إجابتك؟ تواصل مع القناة عبر{" "}
          <a href="/about" className="font-black text-[#FFD015] hover:underline">صفحة من نحن</a> أو قنوات التواصل الرسمية أسفل الموقع.
        </p>
      </div>
    </main>
  );
}
