import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Search, Users, FileText, Hash, UserSearch, MessageSquare, Heart } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { FollowButton } from "@/components/lamma/PostCard";
import { LammaAvatar, VerifiedBadge, formatTimeAgo, RenderTextWithMentions } from "@/components/lamma/LammaShared";

export function LammaSearch() {
  const { isAuthenticated } = useLammaAuth();
  const [location, navigate] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const initialQ = searchParams.get("q") || "";
  const initialType = searchParams.get("type") as "users" | "posts" | null;
  const [q, setQ] = useState(initialQ);
  const [tab, setTab] = useState<"users" | "posts">(initialType || (initialQ.startsWith("#") ? "posts" : "users"));

  const { data } = lammaTrpc.lamma.users.search.useQuery(
    { q: q.trim() || "a" },
    { enabled: tab === "users" && q.trim().length >= 1 },
  );
  const { data: postsData } = lammaTrpc.lamma.posts.search.useQuery(
    { q: q.trim() },
    { enabled: tab === "posts" && q.trim().length >= 1 },
  );
  const { data: myFollowing } = lammaTrpc.lamma.follows.myFollowing.useQuery(undefined, { enabled: isAuthenticated });
  const followingIds = useMemo(() => new Set(myFollowing?.followingIds ?? []), [myFollowing]);

  const users = data?.users ?? [];
  const posts = postsData?.posts ?? [];
  const hasSearched = q.trim().length >= 1;
  const isHashtag = q.trim().startsWith("#");

  return (
    <LammaLayout>
      <main className="mx-auto mt-6 max-w-2xl px-4 pb-16">
        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder={isHashtag ? "ابحث عن #هاشتاغ..." : "ابحث عن مستخدمين أو منشورات في لمة..."}
            autoFocus
            className="w-full rounded-2xl border border-white/10 bg-[#0b0e30]/80 py-3.5 pe-12 ps-4 text-white placeholder-white/40 shadow-xl shadow-black/30 backdrop-blur-xl outline-none transition focus:border-[#FFD015]/50 focus:ring-2 focus:ring-[#FFD015]/20"
          />
        </div>

        {hasSearched && (
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setTab("users")}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-black transition active:scale-[0.97] ${
                tab === "users" ? "bg-[#222590] text-[#FFD015] shadow-lg shadow-[#222590]/40" : "bg-white/5 text-white/60 hover:bg-white/10"
              }`}
            >
              <Users className="h-4 w-4" />
              المستخدمين
            </button>
            <button
              onClick={() => setTab("posts")}
              className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-black transition active:scale-[0.97] ${
                tab === "posts" ? "bg-[#222590] text-[#FFD015] shadow-lg shadow-[#222590]/40" : "bg-white/5 text-white/60 hover:bg-white/10"
              }`}
            >
              <FileText className="h-4 w-4" />
              المنشورات
              {isHashtag && (
                <span className="ml-1 flex items-center gap-0.5 text-xs text-[#FFD015]/80">
                  <Hash className="h-3 w-3" />
                  هاشتاغ
                </span>
              )}
            </button>
          </div>
        )}

        {!hasSearched && (
          <div className="mt-10 rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center backdrop-blur-xl">
            <UserSearch className="mx-auto mb-3 h-10 w-10 text-[#FFD015]/60" />
            <p className="font-black text-white/70">ابحث في لمة</p>
            <p className="mt-1 text-sm text-white/45">ابحث عن المستخدمين أو المنشورات، أو جرّب البحث عن #هاشتاغ مثل #بغداد</p>
          </div>
        )}

        {tab === "users" && hasSearched && users.length === 0 && (
          <div className="mt-10 rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center backdrop-blur-xl">
            <UserSearch className="mx-auto mb-3 h-10 w-10 text-white/30" />
            <p className="font-black text-white/70">لا نتائج لـ &ldquo;{q}&rdquo;</p>
            <p className="mt-1 text-sm text-white/45">جرّب اسمًا أو اسم مستخدم مختلفًا، أو ابحث في تبويب المنشورات</p>
          </div>
        )}

        {tab === "posts" && hasSearched && posts.length === 0 && (
          <div className="mt-10 rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center backdrop-blur-xl">
            <Hash className="mx-auto mb-3 h-10 w-10 text-white/30" />
            <p className="font-black text-white/70">لا منشورات لـ &ldquo;{q}&rdquo;</p>
            <p className="mt-1 text-sm text-white/45">جرّب هاشتاغًا أو كلمة مختلفة</p>
          </div>
        )}

        {tab === "users" && (
          <ul className="mt-5 space-y-3">
            {users.map(u => (
              <li key={u.id} className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0b0e30]/75 px-4 py-3 backdrop-blur-xl transition hover:border-[#FFD015]/20">
                <button
                  onClick={() => navigate(`/lamma/u/${u.username}`)}
                  className="flex flex-1 items-center gap-3 text-right"
                >
                  <LammaAvatar user={u} size={44} />
                  <span className="leading-tight">
                    <span className="flex items-center gap-1.5 font-black text-white">
                      {u.displayName}
                      <VerifiedBadge verified={u.verified} size={14} />
                    </span>
                    <span className="block text-xs text-white/50">@{u.username}</span>
                  </span>
                </button>
                <FollowButton targetUserId={u.id} followed={followingIds.has(u.id)} />
              </li>
            ))}
          </ul>
        )}

        {tab === "posts" && (
          <ul className="mt-5 space-y-4">
            {posts.map(({ post, user }) => (
              <li key={post.id} className="rounded-2xl border border-white/10 bg-[#0b0e30]/75 p-4 backdrop-blur-xl transition hover:border-[#FFD015]/20">
                <button onClick={() => navigate(`/lamma/u/${user.username}`)} className="flex w-full items-center gap-3 text-right">
                  <LammaAvatar user={user} size={40} />
                  <span className="leading-tight">
                    <span className="flex items-center gap-1.5 font-black text-white">
                      {user.displayName}
                      <VerifiedBadge verified={user.verified} size={13} />
                    </span>
                    <span className="block text-xs text-white/50">@{user.username} · {formatTimeAgo(post.createdAt)}</span>
                  </span>
                </button>
                {post.text && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-white/85">
                    <RenderTextWithMentions 
                      text={post.text} 
                      onNavigate={(u) => navigate(`/lamma/u/${u}`)}
                      onHashtag={(h) => navigate(`/lamma/search?q=${encodeURIComponent(h)}&type=posts`)}
                    />
                  </p>
                )}
                {post.imageUrl && (
                  <img src={post.imageUrl} alt="صورة المنشور" className="mt-3 max-h-80 w-full rounded-xl object-cover" />
                )}
                <div className="mt-3 flex items-center gap-4 text-xs text-white/50">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="h-3.5 w-3.5" /> {post.likesCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5" /> {post.commentsCount}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </LammaLayout>
  );
}
