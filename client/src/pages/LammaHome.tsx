import { useState } from "react";
import { toast } from "sonner";
import { Link, useLocation } from "wouter";
import { PenLine, Users } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { PostCard, FollowButton, type PostItem } from "@/components/lamma/PostCard";
import { CreatePostDialog, LammaAvatar } from "@/components/lamma/LammaShared";
import { StoryRail } from "@/components/lamma/StoryRail";

const SUGGESTIONS_LIMIT = 3;

export function LammaHome() {
  const { user, isAuthenticated } = useLammaAuth();
  const [, navigate] = useLocation();
  const [composerOpen, setComposerOpen] = useState(false);
  const { data: feed, isLoading, fetchNextPage } = lammaTrpc.lamma.posts.list.useInfiniteQuery(
    { limit: 12 },
    { getNextPageParam: last => last?.nextCursor ?? undefined },
  );
  const { data: suggested } = lammaTrpc.lammaSocial.explore.suggestedUsers.useQuery(
    { limit: SUGGESTIONS_LIMIT },
    { enabled: isAuthenticated },
  );
  const { data: myFollowing } = lammaTrpc.lamma.follows.myFollowing.useQuery(undefined, { enabled: isAuthenticated });

  const items: PostItem[] = (feed?.pages ?? []).flatMap(p => p.items);
  const hasMore = (feed?.pages.at(-1)?.nextCursor ?? null) !== null;

  return (
    <LammaLayout>
      {/* Hero for guests */}
      {!isAuthenticated && (
        <section className="relative mx-auto mt-6 max-w-3xl overflow-hidden rounded-[2rem] border border-[#FFD015]/20 px-6 py-10 text-center sm:px-10">
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(34,37,144,0.5) 0%, transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(255,208,21,0.15) 0%, transparent 50%)" }} />
          <div className="relative">
            <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#222590] to-[#14165c] shadow-2xl shadow-[#222590]/50">
              <Users className="h-7 w-7 text-[#FFD015]" />
            </span>
            <h1 className="text-3xl font-black text-white sm:text-4xl">أهلًا بك في <span className="text-[#FFD015]">لمّة</span></h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/70">
              المجتمع العراقي لقناة سي بلس الفضائية — شارك رأيك، تابع أصدقاءك، وتفاعل مع جمهور القناة. الحساب الرسمي للقناة موثّق بالعلامة الذهبية.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => navigate("/lamma/register")}
                className="rounded-full bg-gradient-to-br from-[#222590] to-[#14165c] px-7 py-3 font-black text-[#FFD015] shadow-xl shadow-[#222590]/50 transition hover:from-[#2a2ea8] active:scale-[0.97]"
              >
                إنشاء حساب
              </button>
              <button
                onClick={() => navigate("/lamma/login")}
                className="rounded-full border border-[#FFD015]/40 px-7 py-3 font-black text-white transition hover:bg-white/5 active:scale-[0.97]"
              >
                تسجيل الدخول
              </button>
            </div>
          </div>
        </section>
      )}

      <StoryRail />

      {/* Composer trigger for authed users */}
      {isAuthenticated && (
        <section className="mx-auto mt-6 max-w-3xl px-4">
          <div className="flex items-center gap-3 rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-4 backdrop-blur-xl">
            <LammaAvatar user={user} size={42} />
            <button
              onClick={() => setComposerOpen(true)}
              className="flex-1 rounded-full border border-white/10 bg-white/5 py-2.5 px-4 text-right text-sm text-white/45 transition hover:border-[#FFD015]/40 hover:text-white/70"
            >
              بماذا تفكّر يا {user?.displayName}؟
            </button>
            <button
              onClick={() => setComposerOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#222590] to-[#14165c] text-[#FFD015] shadow-lg shadow-[#222590]/50 transition active:scale-95"
              title="منشور جديد"
            >
              <PenLine className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Suggestions sidebar-ish top bar */}
      {isAuthenticated && suggested && suggested.users.length > 0 && (
        <section className="mx-auto mt-5 max-w-3xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-3xl border border-white/10 bg-[#0b0e30]/75 px-4 py-3 backdrop-blur-xl">
            <Link href="/lamma/explore" className="shrink-0 text-sm font-black text-white/85 transition hover:text-[#FFD015]">اقتراحات للمتابعة</Link>
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(suggested.users ?? []).slice(0, SUGGESTIONS_LIMIT).map(u => (
                <Link key={u.id} href={`/lamma/u/${u.username}`} className="flex shrink-0 items-center gap-2 rounded-full bg-white/5 py-1.5 pe-3 transition hover:bg-white/10">
                  <LammaAvatar user={u} size={24} />
                  <span className="text-xs font-black text-white">{u.displayName}</span>
                  <FollowButton targetUserId={u.id} followed={(myFollowing?.followingIds ?? []).includes(u.id)} />
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Feed */}
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-16">
        {isLoading && (
          <div className="space-y-5">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-48 animate-pulse rounded-3xl border border-white/10 bg-white/5" />
            ))}
          </div>
        )}

        {!isLoading && items.length === 0 && (
          <div className="rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center backdrop-blur-xl">
            <Users className="mx-auto mb-3 h-10 w-10 text-white/30" />
            <p className="font-black text-white/70">لا منشورات حتى الآن</p>
            <p className="mt-1 text-sm text-white/45">كن أول من ينشر شيئًا في لمة!</p>
            {isAuthenticated && (
              <button
                onClick={() => setComposerOpen(true)}
                className="mt-4 rounded-full bg-gradient-to-br from-[#222590] to-[#14165c] px-6 py-2.5 font-black text-[#FFD015] transition active:scale-[0.97]"
              >
                اكتب أول منشور
              </button>
            )}
          </div>
        )}

        {items.map(item => (
          <PostCard key={item.post.id} item={item} />
        ))}

        {hasMore && (
          <div className="flex justify-center">
            <button
              onClick={() => fetchNextPage()}
              className="rounded-full border border-[#FFD015]/40 bg-white/5 px-8 py-2.5 font-black text-white transition hover:bg-white/10 active:scale-[0.97]"
            >
              عرض المزيد
            </button>
          </div>
        )}
      </main>

      <CreatePostDialog open={composerOpen} onOpenChange={setComposerOpen} />
    </LammaLayout>
  );
}
