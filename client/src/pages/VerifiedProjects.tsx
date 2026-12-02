import { BadgeCheck, ExternalLink, Landmark, Loader2, ShieldCheck, Star } from "lucide-react";
import { Link } from "wouter";
import { lammaTrpc } from "@/lib/lamma/trpc";

/**
 * صفحة «المشاريع الموثقة» — دليل شامل لكل الإعلانات النشطة المعتمدة من الحسابات الزرقاء.
 */
export function VerifiedProjects() {
  const { data, isLoading, refetch } = lammaTrpc.lamma.verifiedProjects.list.useQuery(undefined, {
    refetchInterval: 60_000,
  });

  return (
    <div
      dir="rtl"
      className="min-h-[70vh] px-4 pb-16 pt-10"
      style={{
        background: "radial-gradient(ellipse at 20% 0%, rgba(34,37,144,0.30) 0%, transparent 55%), radial-gradient(ellipse at 80% 10%, rgba(255,208,21,0.08) 0%, transparent 50%)",
      }}
    >
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#222590] to-[#14165c] shadow-2xl shadow-[#222590]/50">
            <Landmark className="h-8 w-8 text-[#FFD015]" />
          </span>
          <h1 className="text-3xl font-black text-white">المشاريع الموثقة</h1>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-white/60">
            <ShieldCheck className="h-4 w-4 text-[#3b82f6]" />
            دليل المشاريع والفعاليات المعلن عنها من حسابات موثّقة بالعلامة الزرقاء
          </p>
          <p className="mx-auto mt-3 max-w-md rounded-2xl border border-[#FFD015]/20 bg-[#FFD015]/8 px-4 py-2.5 text-xs leading-relaxed text-[#FFD015]/90">
            كل إعلان هنا صدر من صاحب علامة زرقاء (10K متابع) واعتمدته إدارة قناة سي بلس.
          </p>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-white/50">
            <Loader2 className="h-5 w-5 animate-spin text-[#FFD015]" />
            جارٍ تحميل المشاريع الموثقة...
          </div>
        )}

        {!isLoading && (!data?.items || data.items.length === 0) && (
          <div className="rounded-3xl border border-white/10 bg-[#0f1130]/70 p-10 text-center backdrop-blur">
            <Star className="mx-auto mb-3 h-10 w-10 text-white/25" />
            <p className="font-black text-white/70">لا توجد إعلانات موثقة نشطة حاليًا</p>
            <p className="mt-2 text-sm text-white/45">عند اعتماد إعلانات جديدة ستظهر هنا تلقائيًا.</p>
          </div>
        )}

        {!isLoading && data && data.items.length > 0 && (
          <ul className="space-y-4">
            {data.items.map((ad) => {
              const isOwner = ad.ownerVerified === "gold" || ad.ownerVerified === "blue";
              return (
                <li
                  key={ad.id}
                  className="overflow-hidden rounded-3xl border border-[#c0c0c0]/25 bg-[#10123a] shadow-xl shadow-[#222590]/30"
                  style={{
                    boxShadow:
                      "0 0 0 1px rgba(192,192,192,0.18), 0 0 24px rgba(192,192,192,0.14), 0 10px 40px rgba(7,9,28,0.6)",
                  }}
                >
                  {/* Banner */}
                  {ad.imageUrl && (
                    <div className="relative overflow-hidden border-b border-white/10">
                      <img
                        src={ad.imageUrl}
                        alt={ad.title}
                        className="aspect-[16/9] w-full object-cover transition duration-500 hover:scale-[1.02]"
                      />
                      <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-[#3b82f6]/90 px-3 py-1 text-[11px] font-black text-white shadow-lg shadow-black/30 backdrop-blur">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        إعلان من حساب موثّق
                      </span>
                    </div>
                  )}

                  <div className="p-5">
                    <h2 className="text-xl font-black text-white">{ad.title}</h2>
                    {ad.body ? (
                      <p className="mt-2 text-sm leading-relaxed text-white/70">{ad.body}</p>
                    ) : null}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 text-[11px] text-white/50">
                        <span className="flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 fill-[#3b82f6]" viewBox="0 0 24 24">
                            <path d="M12 2L4.5 5.5v5c0 5 3.2 9.6 7.5 11.5 4.3-1.9 7.5-6.5 7.5-11.5v-5L12 2z" />
                          </svg>
                          {ad.ownerVerified === "gold" ? (
                            <span className="font-black text-[#FFD015]">الحساب الرسمي</span>
                          ) : (
                            <span className="font-black text-[#3b82f6]">علامة زرقاء</span>
                          )}
                        </span>
                        {ad.viewsCount > 0 && (
                          <span className="flex items-center gap-1">
                            <Landmark className="h-3.5 w-3.5" />
                            {ad.viewsCount} مشاهدة
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        {ad.linkUrl && (
                          <a
                            href={ad.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 rounded-full bg-gradient-to-br from-[#222590] to-[#14165c] px-4 py-2 text-xs font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] active:scale-[0.97]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            زيارة المشروع
                          </a>
                        )}
                        <button
                          onClick={() => refetch()}
                          className="rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-white/70 transition hover:bg-white/10 active:scale-[0.97]"
                        >
                          تحديث
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Footer CTA */}
        <div className="mt-10 rounded-3xl border border-[#FFD015]/20 bg-[#0f1130]/70 p-6 text-center backdrop-blur">
          <p className="text-sm font-black text-[#FFD015]">أنت صاحب مشروع وتريد الإعلان هنا؟</p>
          <p className="mt-1.5 text-xs leading-relaxed text-white/60">
            انضم إلى لمة، وانشر محتوى رائعًا حتى تصل إلى <span className="font-black text-[#3b82f6]">10,000 متابع</span> وتحصل على العلامة الزرقاء،
            ثم قدم طلب إعلان تجاري من ملفك الشخصي.
          </p>
          <Link
            href="/lamma"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-br from-[#222590] to-[#14165c] px-6 py-2.5 text-sm font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] active:scale-[0.97]"
          >
            <Star className="h-4 w-4" />
            انضم إلى لمة الآن
          </Link>
        </div>
      </div>
    </div>
  );
}
