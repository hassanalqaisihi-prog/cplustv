/**
 * أرشيف الأخبار — صفحة مستقلة لآخر الأخبار المنشورة من لوحة التحكم.
 */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, CalendarDays, Filter, Newspaper, Users, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { NewsCard } from "@/components/NewsCard";
import MobileNavMenu from "@/components/MobileNavMenu";
import { TaxonomyExplorer } from "@/components/TaxonomyExplorer";

export default function NewsArchive() {
  const { data: news = [], isLoading, isError } = trpc.content.news.useQuery();
  const [selectedCategory, setSelectedCategory] = useState("الكل");
  const [selectedMonth, setSelectedMonth] = useState("الكل");

  const categories = useMemo(() => ["الكل", ...Array.from(new Set(news.map(item => item.category || "أخبار")))], [news]);
  const months = useMemo(() => {
    const formatter = new Intl.DateTimeFormat("ar-IQ", { year: "numeric", month: "long" });
    const entries = new Map<string, string>();
    news.forEach((item) => {
      const date = new Date(item.createdAt);
      if (!Number.isNaN(date.getTime())) entries.set(`${date.getFullYear()}-${date.getMonth()}`, formatter.format(date));
    });
    return [{ value: "الكل", label: "كل الأشهر" }, ...Array.from(entries.entries()).map(([value, label]) => ({ value, label }))];
  }, [news]);
  const filteredNews = useMemo(() => news.filter((item) => {
    const categoryMatches = selectedCategory === "الكل" || (item.category || "أخبار") === selectedCategory;
    const date = new Date(item.createdAt);
    const monthMatches = selectedMonth === "الكل" || `${date.getFullYear()}-${date.getMonth()}` === selectedMonth;
    return categoryMatches && monthMatches;
  }), [news, selectedCategory, selectedMonth]);
  const hasFilters = selectedCategory !== "الكل" || selectedMonth !== "الكل";

  return (
    <main dir="rtl" className="cplus-spatial min-h-screen bg-[#090b2b] font-[Cairo] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#12164a]/95 backdrop-blur-xl">
        <div className="container flex min-h-20 items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold text-white transition hover:border-[#FFD015]/70 hover:text-[#FFD015]">
            <ArrowRight className="h-4 w-4" />
            الرئيسية
          </Link>
          <Link href="/lamma" className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-[#FFD015]/40 bg-[#FFD015]/10 px-4 py-2 text-sm font-black text-[#FFD015] shadow-[0_0_16px_#FFD01530] transition-all duration-200 hover:bg-[#FFD015]/25 hover:scale-[1.03]">
            <Users className="h-4 w-4" />
            لمة
          </Link>
          <div className="flex items-center gap-3 text-left">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFD015] text-[#222590] shadow-lg shadow-[#FFD015]/15">
              <Newspaper className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-black">آخر الأخبار</p>
              <p className="text-xs text-white/60">قناة سي بلس الفضائية</p>
            </div>
          </div>
          <MobileNavMenu />
        </div>
      </header>

      <section className="border-b border-[#FFD015]/15 bg-[radial-gradient(circle_at_top_right,_rgba(34,37,144,0.75),_transparent_42%)] py-12 sm:py-16">
        <div className="container">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#FFD015]/35 bg-[#FFD015]/10 px-3 py-1 text-xs font-black text-[#FFD015]">
            <Newspaper className="h-3.5 w-3.5" />
            مركز الأخبار
          </span>
          <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-5xl">آخر أخبار قناة سي بلس</h1>
          <p className="mt-4 max-w-2xl text-sm leading-8 text-white/70 sm:text-base">تابع التغطيات والتقارير والبيانات المنشورة حديثًا من غرفة أخبار قناة سي بلس الفضائية.</p>
        </div>
      </section>

      <section className="container py-10 sm:py-14">
        <TaxonomyExplorer />
        {!isLoading && news.length > 0 && (
          <div className="mb-8 rounded-3xl border border-white/10 bg-[#101333] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm font-black text-white"><Filter className="h-4 w-4 text-[#FFD015]" /> تصفية الأرشيف</p>
              {hasFilters && <button type="button" onClick={() => { setSelectedCategory("الكل"); setSelectedMonth("الكل"); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-[#FFD015] transition hover:bg-[#FFD015]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"><X className="h-4 w-4" />مسح التصفية</button>}
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-[1fr_240px]">
              <div>
                <p className="mb-2 text-xs font-bold text-white/55">القسم</p>
                <div className="flex flex-wrap gap-2">
                  {categories.map(category => <button type="button" key={category} onClick={() => setSelectedCategory(category)} aria-pressed={selectedCategory === category} className={`min-h-11 rounded-xl border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015] ${selectedCategory === category ? "border-[#FFD015] bg-[#FFD015] text-[#171a61]" : "border-white/10 bg-white/[0.03] text-white/75 hover:border-[#FFD015]/45 hover:text-[#FFD015]"}`}>{category}</button>)}
                </div>
              </div>
              <label className="block text-xs font-bold text-white/55">الشهر
                <span className="relative mt-2 block"><CalendarDays className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FFD015]" /><select value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)} className="min-h-11 w-full appearance-none rounded-xl border border-white/10 bg-white/[0.03] px-10 text-sm font-bold text-white outline-none transition focus:border-[#FFD015] focus:ring-2 focus:ring-[#FFD015]/20">{months.map(month => <option key={month.value} value={month.value} className="bg-[#101333]">{month.label}</option>)}</select></span>
              </label>
            </div>
            <p className="mt-4 text-xs text-white/50">{filteredNews.length} {filteredNews.length === 1 ? "نتيجة" : "نتائج"} مطابقة للتصفية الحالية</p>
          </div>
        )}
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-80 animate-pulse rounded-3xl border border-white/10 bg-white/5" />)}
          </div>
        ) : isError ? (
          <div className="rounded-3xl border border-red-300/25 bg-red-400/10 px-6 py-10 text-center text-red-100">تعذر تحميل الأخبار الآن. يرجى المحاولة لاحقًا.</div>
        ) : news.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/5 px-6 py-16 text-center">
            <Newspaper className="mx-auto h-10 w-10 text-[#FFD015]" />
            <h2 className="mt-4 text-xl font-black">لا توجد أخبار منشورة بعد</h2>
            <p className="mt-2 text-sm text-white/60">ستظهر الأخبار هنا فور نشرها من لوحة التحكم.</p>
          </div>
        ) : filteredNews.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-6 py-16 text-center">
            <Filter className="mx-auto h-9 w-9 text-[#FFD015]" />
            <h2 className="mt-4 text-xl font-black">لا توجد أخبار بهذه التصفية</h2>
            <p className="mt-2 text-sm text-white/60">جرّب قسمًا أو شهرًا آخر للاطلاع على أخبار القناة.</p>
            <button type="button" onClick={() => { setSelectedCategory("الكل"); setSelectedMonth("الكل"); }} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#FFD015] px-4 text-sm font-black text-[#171a61] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">عرض كل الأخبار</button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredNews.map((item, index) => <NewsCard key={item.id} item={item} theme="dark" priority={index < 3} />)}
          </div>
        )}
      </section>
    </main>
  );
}
