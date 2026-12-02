import { useMemo } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { Bell, BellRing, MessageCircle, ThumbsUp, UserPlus, MessageSquare, Reply } from "lucide-react";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { LammaAvatar, formatTimeAgo, VerifiedBadge, RenderTextWithMentions } from "@/components/lamma/LammaShared";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";

const typeMeta: Record<string, { label: string; Icon: typeof Bell; accent: string }> = {
  like: { label: "أعجب بمنشورك", Icon: ThumbsUp, accent: "text-[#FFD015]" },
  comment: { label: "علّق على منشورك", Icon: MessageSquare, accent: "text-sky-400" },
  follow: { label: "بدأ بمتابعتك", Icon: UserPlus, accent: "text-violet-400" },
  message: { label: "أرسلك رسالة خاصة", Icon: MessageCircle, accent: "text-emerald-400" },
  post_reply: { label: "ردّ على تعليقك", Icon: Reply, accent: "text-rose-400" },
  mention: { label: "أشار إليك في منشور أو تعليق", Icon: Bell, accent: "text-amber-400" },
};

export default function LammaNotifications() {
  const { user, isAuthenticated } = useLammaAuth();
  const [, navigate] = useLocation();
  const utils = lammaTrpc.useUtils();

  const { data, isPending, fetchNextPage, hasNextPage, isFetchingNextPage } = lammaTrpc.lamma.notifications.list.useInfiniteQuery(
    { limit: 20 },
    {
      enabled: isAuthenticated,
      getNextPageParam: last => last?.nextCursor ?? undefined,
    },
  );

  const items = useMemo(() => (data?.pages ?? []).flatMap(p => p.items), [data]);

  const markAllReadMut = lammaTrpc.lamma.notifications.markAllRead.useMutation({
    onSuccess: () => {
      void utils.lamma.notifications.list.invalidate();
      void utils.lamma.notifications.unreadCount.invalidate();
      toast.success("تم تحديد كل الإشعارات كمقروءة");
    },
  });

  const deleteMut = lammaTrpc.lamma.notifications.delete.useMutation({
    onMutate: async ({ id }) => {
      await utils.lamma.notifications.list.cancel();
      const prev = utils.lamma.notifications.list.getInfiniteData();
      utils.lamma.notifications.list.setInfiniteData(
        { limit: 20 },
        old => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map(p => ({ ...p, items: p.items.filter(i => i.id !== id) })),
          };
        },
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) utils.lamma.notifications.list.setInfiniteData({ limit: 20 }, ctx.prev);
    },
    onSettled: () => {
      void utils.lamma.notifications.list.invalidate();
      void utils.lamma.notifications.unreadCount.invalidate();
    },
  });

  if (!isAuthenticated || !user) {
    return (
      <LammaLayout>
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <Bell className="mx-auto mb-4 h-12 w-12 text-[#FFD015]/60" />
          <p className="mb-6 text-lg font-black text-white">سجّل دخولك إلى لمة لعرض الإشعارات</p>
          <button
            onClick={() => navigate("/lamma/login")}
            className="rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-8 py-3 font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] active:scale-[0.97]"
          >
            دخول
          </button>
        </div>
      </LammaLayout>
    );
  }

  return (
    <LammaLayout>
      <div className="mx-auto max-w-3xl px-4 pb-10 pt-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-xl font-black text-white">
            <BellRing className="h-6 w-6 text-[#FFD015]" />
            الإشعارات
          </h1>
          {items.some(i => !i.readAt) && (
            <button
              onClick={() => markAllReadMut.mutate()}
              disabled={markAllReadMut.isPending}
              className="rounded-xl bg-white/6 px-4 py-2.5 text-sm font-black text-white transition hover:bg-white/12 hover:text-[#FFD015] active:scale-[0.97] disabled:opacity-50"
            >
              تحديد الكل كمقروء
            </button>
          )}
        </div>

        {isPending && <p className="py-10 text-center text-sm text-white/50">جاري تحميل الإشعارات...</p>}

        {!isPending && items.length === 0 && (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
            <Bell className="mx-auto mb-3 h-10 w-10 text-white/30" />
            <p className="text-sm text-white/55">لا توجد إشعارات بعد</p>
            <p className="mt-1 text-xs text-white/35">ستظهر هنا الإعجابات والتعليقات والمتابعات والرسائل الخاصة</p>
          </div>
        )}

        <div className="space-y-2">
          {items.map(n => {
            const meta = typeMeta[n.type] ?? typeMeta.follow;
            const Icon = meta.Icon;
            return (
              <div
                key={n.id}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-right transition ${
                  n.readAt ? "border-white/6 bg-white/[0.03]" : "border-[#FFD015]/25 bg-[#FFD015]/[0.06]"
                }`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] ${meta.accent}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <button
                  onClick={() => {
                    if (n.postId) {
                      const metadata = n.metadata as { postOwnerUsername?: string } | null;
                      const owner = metadata?.postOwnerUsername || n.actor.username;
                      
                      if (n.type === 'comment' || n.type === 'like') {
                        navigate(`/lamma/u/${user.username}#post-${n.postId}`);
                      } else {
                        navigate(`/lamma/u/${owner}#post-${n.postId}`);
                      }
                    } else {
                      navigate(`/lamma/u/${n.actor.username}`);
                    }
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5"
                >
                  <LammaAvatar user={n.actor} size={40} />
                  <span className="leading-tight">
                    <span className="flex items-center gap-1.5 text-sm font-black text-white">
                      {n.actor.displayName}
                      <VerifiedBadge verified={n.actor.verified} size={13} />
                    </span>
                    <span className="block text-xs text-white/60">
                      <RenderTextWithMentions 
                        text={(n.metadata as any)?.text || meta.label} 
                        onNavigate={(username) => navigate(`/lamma/u/${username}`)}
                        onHashtag={(tag) => navigate(`/lamma/search?q=${encodeURIComponent('#' + tag)}&type=posts`)}
                      />
                    </span>
                    <span className="block text-[10px] text-white/35">{formatTimeAgo(n.createdAt)}</span>
                  </span>
                </button>
                <button
                  onClick={() => deleteMut.mutate({ id: n.id })}
                  disabled={deleteMut.isPending}
                  className="shrink-0 rounded-lg p-2 text-white/35 transition hover:bg-white/8 hover:text-red-300 disabled:opacity-50"
                  title="حذف"
                >
                  <span className="block h-1.5 w-1.5 rounded-full bg-current" />
                </button>
              </div>
            );
          })}
        </div>

        {hasNextPage && (
          <div className="mt-6 text-center">
            <button
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="rounded-xl border border-white/10 bg-white/[0.05] px-6 py-2.5 text-sm font-black text-white/75 transition hover:border-[#FFD015]/40 hover:text-[#FFD015] disabled:opacity-50"
            >
              {isFetchingNextPage ? "جاري التحميل..." : "تحميل المزيد"}
            </button>
          </div>
        )}
      </div>
    </LammaLayout>
  );
}
