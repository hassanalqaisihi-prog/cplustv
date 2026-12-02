import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Compass, Flame, Hash, SlidersHorizontal, Sparkles, TrendingUp, UserPlus, Users } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { FollowButton, PostCard } from "@/components/lamma/PostCard";
import { LammaAvatar, VerifiedBadge } from "@/components/lamma/LammaShared";
import { Chip, EmptyState, ErrorState, PageTitle, Panel, PostContext, SkeletonList, primaryButtonClass } from "@/components/lamma/LammaUi";

type Tab = "foryou" | "following" | "trending" | "people";
type Range = "day" | "week" | "month";

const PREF_KEY = "lamma:feed:useInterests";

function readInterestPref(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) !== "0";
  } catch {
    return true;
  }
}

const RANGE_LABELS: Record<Range, string> = { day: "اليوم", week: "هذا الأسبوع", month: "هذا الشهر" };

export default function LammaExplore() {
  const { isAuthenticated } = useLammaAuth();
  const [tab, setTab] = useState<Tab>("foryou");
  const [range, setRange] = useState<Range>("week");
  const [useInterests, setUseInterests] = useState<boolean>(readInterestPref);
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREF_KEY, useInterests ? "1" : "0");
    } catch {
      /* التخزين المحلي غير متاح: يبقى الخيار لهذه الجلسة فقط */
    }
  }, [useInterests]);

  const feedMode = tab === "following" ? "following" : "foryou";
  const feed = lammaTrpc.lammaSocial.feed.list.useQuery(
    { mode: feedMode, limit: 30, useInterests },
    { enabled: tab === "foryou" || tab === "following" },
  );
  const trending = lammaTrpc.lammaSocial.explore.trending.useQuery({ range }, { enabled: tab === "trending" });
  const people = lammaTrpc.lammaSocial.explore.suggestedUsers.useQuery({ limit: 18 }, { enabled: tab === "people" });
  const { data: myFollowing } = lammaTrpc.lamma.follows.myFollowing.useQuery(undefined, { enabled: isAuthenticated });
  const followingIds = useMemo(() => new Set(myFollowing?.followingIds ?? []), [myFollowing]);

  return (
    <LammaLayout>
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-20">
        <PageTitle
          Icon={Compass}
          title="استكشف لمّة"
          subtitle="محتوى مرتّب حسب اهتماماتك، وما يتداوله المجتمع الآن، وحسابات تستحق المتابعة."
        />

        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Chip active={tab === "foryou"} onClick={() => setTab("foryou")}>لك</Chip>
          {isAuthenticated && <Chip active={tab === "following"} onClick={() => setTab("following")}>مَن أتابعهم</Chip>}
          <Chip active={tab === "trending"} onClick={() => setTab("trending")}>الرائج</Chip>
          <Chip active={tab === "people"} onClick={() => setTab("people")}>حسابات مقترحة</Chip>
        </div>

        {/* ---------- لك / المتابَعون ---------- */}
        {(tab === "foryou" || tab === "following") && (
          <>
            {tab === "foryou" && isAuthenticated && (
              <Panel className="p-4">
                <button
                  type="button"
                  onClick={() => setControlsOpen(v => !v)}
                  aria-expanded={controlsOpen}
                  className="flex w-full items-center justify-between text-sm font-black text-white/85"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#FFD015]" />
                    تحكّم في توصياتك
                  </span>
                  <span className="text-xs font-bold text-white/45">{controlsOpen ? "إخفاء" : "عرض"}</span>
                </button>
                {controlsOpen && (
                  <div className="mt-3 space-y-3 border-t border-white/8 pt-3 animate-in fade-in slide-in-from-top-1 duration-200">
                    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-white/75">
                      <span>
                        <span className="block font-bold text-white/90">استخدم اهتماماتي في الترتيب</span>
                        <span className="block text-xs text-white/45">نطابق كلمات اهتماماتك في ملفك الشخصي مع نصوص المنشورات.</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={useInterests}
                        onChange={e => setUseInterests(e.target.checked)}
                        className="h-5 w-5 shrink-0 accent-[#FFD015]"
                      />
                    </label>
                    {useInterests && (
                      <div className="flex flex-wrap gap-1.5">
                        {(feed.data?.interests ?? []).length === 0 ? (
                          <p className="text-xs text-white/45">
                            لم تُضف اهتمامات بعد. أضفها من إعدادات ملفك الشخصي ليصبح الموجز أدقّ.
                          </p>
                        ) : (
                          (feed.data?.interests ?? []).map(interest => (
                            <span key={interest} className="rounded-full bg-white/8 px-3 py-1 text-xs font-bold text-white/70">
                              {interest}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                    <p className="text-xs leading-relaxed text-white/40">
                      الترتيب يعتمد على: حداثة المنشور، حجم التفاعل، متابعتك لصاحبه، ومجتمعاتك. يظهر السبب فوق كل منشور.
                    </p>
                  </div>
                )}
              </Panel>
            )}

            {feed.isLoading && <SkeletonList />}
            {feed.isError && <ErrorState message={feed.error.message} onRetry={() => void feed.refetch()} />}
            {feed.data && feed.data.items.length === 0 && (
              <EmptyState
                Icon={tab === "following" ? Users : Sparkles}
                title={tab === "following" ? "لا جديد ممن تتابعهم" : "لا منشورات بعد"}
                hint={tab === "following" ? "تابع حسابات أكثر ليمتلئ هذا الموجز." : "كن أول من ينشر في لمّة."}
                action={
                  tab === "following" ? (
                    <button type="button" className={primaryButtonClass} onClick={() => setTab("people")}>
                      <UserPlus className="h-4 w-4" />
                      اكتشف حسابات
                    </button>
                  ) : undefined
                }
              />
            )}
            <div className="space-y-5">
              {(feed.data?.items ?? []).map(item => (
                <div key={item.post.id}>
                  <PostContext reason={item.reason} repostedBy={item.repostedBy} community={item.community} />
                  <PostCard item={{ post: item.post, user: item.user }} />
                </div>
              ))}
            </div>
          </>
        )}

        {/* ---------- الرائج ---------- */}
        {tab === "trending" && (
          <>
            <div className="flex gap-2">
              {(Object.keys(RANGE_LABELS) as Range[]).map(key => (
                <Chip key={key} active={range === key} onClick={() => setRange(key)}>
                  {RANGE_LABELS[key]}
                </Chip>
              ))}
            </div>
            {trending.isLoading && <SkeletonList count={2} />}
            {trending.isError && <ErrorState message={trending.error.message} onRetry={() => void trending.refetch()} />}
            {trending.data && (
              <>
                <Panel className="p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-white/90">
                    <TrendingUp className="h-4 w-4 text-[#FFD015]" />
                    الوسوم الرائجة
                  </h2>
                  {trending.data.tags.length === 0 ? (
                    <p className="text-sm text-white/45">لا وسوم متداولة في هذه الفترة. أضف #وسماً إلى منشورك ليظهر هنا.</p>
                  ) : (
                    <ol className="grid gap-2 sm:grid-cols-2">
                      {trending.data.tags.map((tag, index) => (
                        <li key={tag.tag}>
                          <Link
                            href={`/lamma/tag/${encodeURIComponent(tag.tag)}`}
                            className="group flex items-center gap-3 rounded-2xl border border-white/6 bg-white/[0.03] px-4 py-3 transition duration-200 hover:-translate-y-0.5 hover:border-[#FFD015]/30 hover:bg-white/[0.06]"
                          >
                            <span className="w-5 text-center text-sm font-black text-white/35">{index + 1}</span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1 truncate font-black text-white group-hover:text-[#FFD015]">
                                <Hash className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                                {tag.tag}
                              </span>
                              <span className="block text-xs text-white/45">
                                {tag.posts} منشور · {tag.engagement} تفاعل
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>

                <h2 className="flex items-center gap-2 px-1 text-sm font-black text-white/90">
                  <Flame className="h-4 w-4 text-orange-400" />
                  الأكثر تفاعلاً
                </h2>
                {trending.data.topPosts.length === 0 ? (
                  <EmptyState Icon={Flame} title="لا منشورات متفاعَل معها في هذه الفترة" hint="جرّب فترة أطول." />
                ) : (
                  <div className="space-y-5">
                    {trending.data.topPosts.map(item => (
                      <PostCard key={item.post.id} item={{ post: item.post, user: item.user }} />
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ---------- حسابات مقترحة ---------- */}
        {tab === "people" && (
          <>
            {people.isLoading && <SkeletonList count={4} height="h-20" />}
            {people.isError && <ErrorState message={people.error.message} onRetry={() => void people.refetch()} />}
            {people.data && people.data.users.length === 0 && (
              <EmptyState Icon={Users} title="لا اقتراحات حالياً" hint="أنت تتابع كل الحسابات المتاحة، أو لم ينضم أعضاء جدد بعد." />
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {(people.data?.users ?? []).map(u => (
                <Panel key={u.id} className="flex items-center gap-3 p-4 transition duration-200 hover:border-[#FFD015]/25">
                  <Link href={`/lamma/u/${u.username}`} className="shrink-0">
                    <LammaAvatar user={u} size={48} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/lamma/u/${u.username}`} className="flex items-center gap-1.5 truncate text-sm font-black text-white hover:text-[#FFD015]">
                      <span className="truncate">{u.displayName}</span>
                      <VerifiedBadge verified={u.verified} size={13} />
                    </Link>
                    <p className="truncate text-xs text-white/45" dir="ltr">@{u.username}</p>
                    <p className="mt-0.5 text-xs text-white/50">
                      {u.mutualCount > 0 ? `يتابعه ${u.mutualCount} ممن تتابعهم` : `${u.followersCount} متابع`}
                    </p>
                  </div>
                  <FollowButton targetUserId={u.id} followed={followingIds.has(u.id)} />
                </Panel>
              ))}
            </div>
          </>
        )}
      </main>
    </LammaLayout>
  );
}
