import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Award, Bookmark, Heart, LayoutDashboard, Lock, MessageCircle, PenLine, Repeat2, Settings, Sparkles, TrendingUp, UserPlus, Users, UsersRound } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { PostCard } from "@/components/lamma/PostCard";
import { LammaAvatar, VerifiedBadge } from "@/components/lamma/LammaShared";
import { EmptyState, ErrorState, PageTitle, Panel, SkeletonList, ghostButtonClass, primaryButtonClass } from "@/components/lamma/LammaUi";

function ProgressBar({ value, max }: { value: number; max: number }) {
  const percent = max <= 0 ? 100 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-l from-[#FFD015] to-[#f5a524] transition-[width] duration-700 ease-out" style={{ width: `${percent}%` }} />
    </div>
  );
}

export default function LammaDashboard() {
  const { user, isAuthenticated, isLoading: authLoading } = useLammaAuth();
  const [, navigate] = useLocation();
  const dashboard = lammaTrpc.lammaSocial.me.dashboard.useQuery(undefined, { enabled: isAuthenticated });
  const myCommunities = lammaTrpc.lammaSocial.communities.list.useQuery({ mine: true }, { enabled: isAuthenticated });

  useEffect(() => {
    if (!authLoading && !isAuthenticated) navigate("/lamma/login");
  }, [authLoading, isAuthenticated, navigate]);

  if (!isAuthenticated || !user) {
    return (
      <LammaLayout>
        <main className="mx-auto mt-5 max-w-3xl px-4 pb-20">
          <SkeletonList count={2} />
        </main>
      </LammaLayout>
    );
  }

  const data = dashboard.data;
  const statCards = data
    ? [
        { label: "منشوراتي", value: data.stats.posts, Icon: PenLine },
        { label: "إعجابات حصدتها", value: data.stats.likesReceived, Icon: Heart },
        { label: "تعليقات وصلتني", value: data.stats.commentsReceived, Icon: MessageCircle },
        { label: "إعادات نشر", value: data.stats.repostsReceived, Icon: Repeat2 },
        { label: "متابِعون", value: data.stats.followers, Icon: Users },
        { label: "أتابعهم", value: data.stats.following, Icon: UserPlus },
      ]
    : [];
  const unlockedCount = data ? data.achievements.filter(a => a.unlocked).length : 0;

  return (
    <LammaLayout>
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-20">
        <PageTitle
          Icon={LayoutDashboard}
          title="لوحتي"
          subtitle="نشاطك وأثرك في لمّة، محسوب من بياناتك الفعلية."
          action={
            <Link href={`/lamma/u/${encodeURIComponent(user.username)}?tab=settings`} className={`${ghostButtonClass} shrink-0 px-4`}>
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">الإعدادات</span>
            </Link>
          }
        />

        {dashboard.isLoading && <SkeletonList count={3} height="h-32" />}
        {dashboard.isError && <ErrorState message={dashboard.error.message} onRetry={() => void dashboard.refetch()} />}

        {data && (
          <>
            {/* بطاقة المستوى */}
            <Panel className="relative overflow-hidden p-5">
              <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 85% 0%, rgba(255,208,21,0.16) 0%, transparent 55%), radial-gradient(ellipse at 0% 100%, rgba(34,37,144,0.55) 0%, transparent 60%)" }} />
              <div className="relative flex items-center gap-4">
                <Link href={`/lamma/u/${user.username}`} className="shrink-0 transition active:scale-95">
                  <LammaAvatar user={user} size={64} />
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-lg font-black text-white">
                    <span className="truncate">{user.displayName}</span>
                    <VerifiedBadge verified={user.verified} size={15} />
                  </p>
                  <p className="text-sm font-bold text-[#FFD015]">
                    المستوى {data.level.level} · {data.level.title}
                  </p>
                  <div className="mt-2 space-y-1">
                    <ProgressBar value={data.level.points - data.level.floor} max={data.level.next === null ? 0 : data.level.next - data.level.floor} />
                    <p className="text-xs text-white/50">
                      {data.level.points.toLocaleString("ar-IQ")} نقطة
                      {data.level.next !== null && ` · ${(data.level.next - data.level.points).toLocaleString("ar-IQ")} نقطة للمستوى التالي`}
                    </p>
                  </div>
                </div>
              </div>
            </Panel>

            {/* هذا الأسبوع */}
            <Panel className="p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-white/90">
                <TrendingUp className="h-4 w-4 text-[#FFD015]" />
                آخر 7 أيام
              </h2>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  { label: "منشور", value: data.week.posts },
                  { label: "إعجاب جديد", value: data.week.likesReceived },
                  { label: "متابع جديد", value: data.week.newFollowers },
                ].map(item => (
                  <div key={item.label} className="rounded-2xl bg-white/[0.04] px-2 py-3">
                    <p className="text-2xl font-black tabular-nums text-white">{item.value.toLocaleString("ar-IQ")}</p>
                    <p className="text-xs font-bold text-white/50">{item.label}</p>
                  </div>
                ))}
              </div>
            </Panel>

            {/* الإحصاءات */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {statCards.map(({ label, value, Icon }) => (
                <Panel key={label} className="p-4 transition duration-200 hover:border-white/20">
                  <Icon className="mb-2 h-5 w-5 text-[#FFD015]" />
                  <p className="text-2xl font-black tabular-nums text-white">{value.toLocaleString("ar-IQ")}</p>
                  <p className="text-xs font-bold text-white/50">{label}</p>
                </Panel>
              ))}
            </div>

            {/* الإنجازات */}
            <Panel className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-black text-white/90">
                  <Award className="h-4 w-4 text-[#FFD015]" />
                  الإنجازات
                </h2>
                <span className="text-xs font-bold text-white/45">
                  {unlockedCount} من {data.achievements.length}
                </span>
              </div>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {data.achievements.map(achievement => (
                  <li
                    key={achievement.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      achievement.unlocked ? "border-[#FFD015]/30 bg-[#FFD015]/[0.07]" : "border-white/6 bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          achievement.unlocked ? "bg-[#FFD015] text-[#07091c]" : "bg-white/8 text-white/35"
                        }`}
                      >
                        {achievement.unlocked ? <Award className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-black ${achievement.unlocked ? "text-white" : "text-white/70"}`}>{achievement.title}</p>
                        <p className="text-xs leading-relaxed text-white/50">{achievement.description}</p>
                        {!achievement.unlocked && (
                          <div className="mt-2 flex items-center gap-2">
                            <ProgressBar value={achievement.current} max={achievement.target} />
                            <span className="shrink-0 text-[10px] font-bold tabular-nums text-white/45">
                              {achievement.current}/{achievement.target}
                            </span>
                          </div>
                        )}
                      </div>
                      <span className={`shrink-0 text-xs font-black ${achievement.unlocked ? "text-[#FFD015]" : "text-white/30"}`}>+{achievement.points}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>

            {/* الاهتمامات */}
            <Panel className="p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-white/90">
                <Sparkles className="h-4 w-4 text-[#FFD015]" />
                خريطة اهتماماتي
              </h2>
              {data.interests.length === 0 ? (
                <p className="text-sm leading-relaxed text-white/50">
                  لم تُضف اهتمامات بعد. أضفها من{" "}
                  <Link href={`/lamma/u/${encodeURIComponent(user.username)}?tab=settings`} className="font-black text-[#FFD015] hover:underline">
                    إعدادات الملف الشخصي
                  </Link>{" "}
                  ليُرتَّب موجز «لك» على أساسها.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {data.interests.map(interest => (
                    <Link
                      key={interest}
                      href={`/lamma/tag/${encodeURIComponent(interest)}`}
                      className="rounded-full bg-white/8 px-3.5 py-1.5 text-xs font-black text-white/80 transition hover:bg-[#FFD015] hover:text-[#07091c]"
                    >
                      {interest}
                    </Link>
                  ))}
                </div>
              )}
            </Panel>

            {/* مجتمعاتي */}
            <Panel className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-black text-white/90">
                  <UsersRound className="h-4 w-4 text-[#FFD015]" />
                  مجتمعاتي
                </h2>
                <Link href="/lamma/communities" className="text-xs font-black text-[#FFD015] hover:underline">
                  تصفّح الكل
                </Link>
              </div>
              {(myCommunities.data?.communities ?? []).length === 0 ? (
                <p className="text-sm text-white/50">لم تنضم إلى أي مجتمع بعد.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(myCommunities.data?.communities ?? []).map(c => (
                    <Link key={c.id} href={`/lamma/c/${c.slug}`} className="rounded-full border border-white/10 px-3.5 py-1.5 text-xs font-black text-white/80 transition hover:border-[#FFD015]/40 hover:text-[#FFD015]">
                      {c.name}
                    </Link>
                  ))}
                </div>
              )}
            </Panel>

            {/* أفضل منشور */}
            <h2 className="flex items-center gap-2 px-1 text-sm font-black text-white/90">
              <Bookmark className="h-4 w-4 text-[#FFD015]" />
              أكثر منشوراتي تفاعلاً
            </h2>
            {data.topPost ? (
              <PostCard item={{ post: data.topPost, user }} />
            ) : (
              <EmptyState
                Icon={PenLine}
                title="لم تنشر شيئاً بعد"
                hint="أول منشور يفتح لك أول إنجاز."
                action={<Link href="/lamma" className={primaryButtonClass}>اكتب منشورك الأول</Link>}
              />
            )}
          </>
        )}
      </main>
    </LammaLayout>
  );
}
