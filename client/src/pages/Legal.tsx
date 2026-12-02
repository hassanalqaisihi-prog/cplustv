import { ArrowRight, FileText, ShieldCheck } from "lucide-react";

type LegalPageProps = { kind: "privacy" | "terms" };

const policySections = [
  ["ما الذي نجمعه؟", "نجمع فقط المعلومات التي يقدّمها الزائر طوعًا، مثل بيانات نموذج التواصل."],
  ["لماذا نستخدمها؟", "نستخدم هذه البيانات لتقديم الخدمة المطلوبة والرد على التواصل. لا نبيع بياناتك ولا نستخدمها للتسويق."],
  ["الحفظ والحماية", "نقيّد الوصول إلى البيانات على إدارة القناة المصرح لها، ونحتفظ بها بالقدر اللازم لتقديم الخدمة أو الامتثال للالتزامات التشغيلية."],
  ["حقوقك", "يمكنك طلب تحديث أو حذف بياناتك في أي وقت. للتواصل استخدم قنوات القناة الرسمية."],
];

const termsSections = [
  ["استخدام الموقع", "يُستخدم الموقع لمتابعة بث ومحتوى قناة CPlus TV. يجب استخدامه بصورة قانونية وبما لا يضر بالموقع أو بالمستخدمين الآخرين."],
  ["المحتوى والملكية", "المواد المنشورة تعود لمالكيها أو للقناة بحسب السياق. لا يجوز نسخ أو إعادة نشر المحتوى إلا بما يسمح به القانون أو بإذن من صاحب الحق."],
  ["الروابط والخدمات الخارجية", "قد يقود الموقع إلى منصات خارجية مثل يوتيوب وشبكات التواصل. تخضع تلك الخدمات لشروطها وسياسات الخصوصية الخاصة بها."],
  ["التعديلات والتواصل", "قد نحدّث هذه الشروط عند تطوير الخدمات. الاستمرار في استخدام الموقع بعد النشر يعني الاطلاع على النسخة المحدثة."],
];

export default function Legal({ kind }: LegalPageProps) {
  const privacy = kind === "privacy";
  const sections = privacy ? policySections : termsSections;
  const title = privacy ? "سياسة الخصوصية" : "شروط الاستخدام";
  const icon = privacy ? <ShieldCheck className="h-7 w-7" aria-hidden="true" /> : <FileText className="h-7 w-7" aria-hidden="true" />;

  return (
    <main dir="rtl" className="cplus-spatial min-h-screen bg-[#0b0d2d] px-4 py-8 text-white sm:px-6 lg:py-12">
      <div className="mx-auto max-w-3xl">
        <a href="/" className="mb-8 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-bold text-white transition hover:border-[#FFD015]/60 hover:text-[#FFD015]">
          <ArrowRight className="h-4 w-4" aria-hidden="true" /> العودة إلى الرئيسية
        </a>
        <header className="rounded-3xl border border-[#FFD015]/25 bg-gradient-to-br from-[#222590] to-[#121545] p-7 shadow-2xl shadow-black/20 sm:p-10">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFD015] text-[#111548]">{icon}</div>
          <p className="text-sm font-bold text-[#FFD015]">CPlus TV</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-4 max-w-2xl leading-8 text-white/75">نسخة مبسطة وواضحة لمتابعي قناة سي بلس الفضائية. آخر تحديث: 19 أغسطس 2026.</p>
        </header>
        <section className="mt-6 space-y-4">
          {sections.map(([heading, body], index) => (
            <article key={heading} className="rounded-2xl border border-white/10 bg-white/[0.035] p-6">
              <p className="text-xs font-black text-[#FFD015]">{String(index + 1).padStart(2, "0")}</p>
              <h2 className="mt-2 text-xl font-black">{heading}</h2>
              <p className="mt-3 leading-8 text-white/70">{body}</p>
            </article>
          ))}
        </section>
        <p className="mt-7 rounded-2xl border border-white/10 bg-black/15 p-5 text-sm leading-7 text-white/65">للاستفسارات المتعلقة بالخصوصية أو هذه الشروط، تواصل مع القناة عبر قنوات التواصل الرسمية الظاهرة في الموقع.</p>
      </div>
    </main>
  );
}
