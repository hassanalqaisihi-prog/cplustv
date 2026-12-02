import { useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { toast } from "sonner";
import { ArrowRight, ImagePlus, Loader2, Send, UsersRound, X } from "lucide-react";
import { LAMMA_COMMUNITY_CATEGORY_LABELS } from "@shared/lammaSocial";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { PostCard } from "@/components/lamma/PostCard";
import { LammaAvatar, VerifiedBadge, useUploadMedia } from "@/components/lamma/LammaShared";
import { EmptyState, ErrorState, Panel, SkeletonList, ghostButtonClass, primaryButtonClass } from "@/components/lamma/LammaUi";
import { JoinCommunityButton } from "./LammaCommunities";

function CommunityComposer({ communityId, slug }: { communityId: number; slug: string }) {
  const { user } = useLammaAuth();
  const utils = lammaTrpc.useUtils();
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { uploadMedia, isPending: uploading } = useUploadMedia();
  const mutation = lammaTrpc.lammaSocial.communities.createPost.useMutation({
    onSuccess: () => {
      toast.success("نُشر في المجتمع");
      setText("");
      setImageUrl(null);
      void utils.lammaSocial.communities.posts.invalidate({ slug });
      void utils.lammaSocial.communities.get.invalidate({ slug });
      void utils.lamma.posts.list.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("اختر صورة");
      return;
    }
    const uploaded = await uploadMedia(file);
    if (uploaded?.type === "image") setImageUrl(uploaded.url);
  };

  const canSubmit = (text.trim().length > 0 || imageUrl !== null) && !mutation.isPending && !uploading;

  return (
    <Panel className="p-4">
      <div className="flex gap-3">
        <LammaAvatar user={user} size={40} />
        <div className="min-w-0 flex-1 space-y-3">
          <textarea
            value={text}
            onChange={e => setText(e.target.value.slice(0, 3000))}
            rows={3}
            placeholder="شارك المجتمع بفكرة أو سؤال... استخدم #وسم و @اسم_مستخدم"
            className="w-full resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20"
          />
          {imageUrl && (
            <div className="relative inline-block">
              <img src={imageUrl} alt="معاينة الصورة المرفقة" className="max-h-48 rounded-2xl border border-white/10 object-cover" />
              <button
                type="button"
                onClick={() => setImageUrl(null)}
                aria-label="إزالة الصورة"
                className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex items-center justify-between">
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={event => void onFile(event)} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className={`${ghostButtonClass} px-4 py-2`}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              صورة
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => mutation.mutate({ communityId, text: text.trim() || null, imageUrl })}
              className={primaryButtonClass}
            >
              {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              نشر
            </button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

export default function LammaCommunity() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug ?? "";
  const [, navigate] = useLocation();
  const { isAuthenticated } = useLammaAuth();
  const info = lammaTrpc.lammaSocial.communities.get.useQuery({ slug }, { enabled: slug.length > 0, retry: false });
  const posts = lammaTrpc.lammaSocial.communities.posts.useInfiniteQuery(
    { slug, limit: 15 },
    { enabled: info.isSuccess, getNextPageParam: last => last.nextCursor ?? undefined },
  );
  const items = (posts.data?.pages ?? []).flatMap(page => page.items);
  const data = info.data;

  return (
    <LammaLayout>
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-20">
        <button type="button" onClick={() => navigate("/lamma/communities")} className="flex items-center gap-1.5 text-sm font-bold text-white/55 transition hover:text-[#FFD015]">
          <ArrowRight className="h-4 w-4" />
          كل المجتمعات
        </button>

        {info.isLoading && <SkeletonList count={1} height="h-56" />}
        {info.isError && (
          <EmptyState
            Icon={UsersRound}
            title="المجتمع غير موجود"
            hint="ربما تغيّر الرابط أو حُذف المجتمع."
            action={<Link href="/lamma/communities" className={primaryButtonClass}>تصفّح المجتمعات</Link>}
          />
        )}

        {data && (
          <>
            <Panel className="overflow-hidden">
              {data.community.coverImage ? (
                <img src={data.community.coverImage} alt="" className="h-32 w-full object-cover sm:h-40" />
              ) : (
                <div aria-hidden className="h-32 sm:h-40" style={{ background: "radial-gradient(ellipse at 20% 0%, rgba(255,208,21,0.28) 0%, transparent 55%), linear-gradient(120deg,#222590 0%,#14165c 70%)" }} />
              )}
              <div className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="text-xl font-black text-white sm:text-2xl">{data.community.name}</h1>
                    <p className="mt-0.5 text-xs font-bold text-white/50">
                      {LAMMA_COMMUNITY_CATEGORY_LABELS[data.community.category]} · {data.community.membersCount.toLocaleString("ar-IQ")} عضو ·{" "}
                      {data.community.postsCount.toLocaleString("ar-IQ")} منشور
                    </p>
                  </div>
                  <JoinCommunityButton communityId={data.community.id} joined={data.joined} isOwner={data.role === "owner"} />
                </div>
                {data.community.description && <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/70">{data.community.description}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-3">
                  {data.owner && (
                    <Link href={`/lamma/u/${data.owner.username}`} className="flex items-center gap-2 text-xs text-white/55 transition hover:text-white">
                      <LammaAvatar user={data.owner} size={24} />
                      <span>
                        أسّسه <span className="font-black text-white/85">{data.owner.displayName}</span>
                      </span>
                      <VerifiedBadge verified={data.owner.verified} size={12} />
                    </Link>
                  )}
                  {data.recentMembers.length > 0 && (
                    <div className="flex items-center">
                      {data.recentMembers.slice(0, 8).map(member => (
                        <Link key={member.id} href={`/lamma/u/${member.username}`} title={member.displayName} className="-ms-2 rounded-full ring-2 ring-[#0b0e30] transition first:ms-0 hover:z-10 hover:scale-110">
                          <LammaAvatar user={member} size={28} />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Panel>

            {data.joined ? (
              <CommunityComposer communityId={data.community.id} slug={slug} />
            ) : (
              <Panel className="p-4 text-center text-sm text-white/60">
                {isAuthenticated ? "انضم إلى المجتمع لتشارك بمنشوراتك." : "سجّل الدخول وانضم إلى المجتمع لتشارك بمنشوراتك."}
              </Panel>
            )}

            {posts.isLoading && <SkeletonList />}
            {posts.isError && <ErrorState message={posts.error.message} onRetry={() => void posts.refetch()} />}
            {posts.data && items.length === 0 && (
              <EmptyState Icon={UsersRound} title="لا منشورات في هذا المجتمع بعد" hint={data.joined ? "اكتب أول منشور وافتح النقاش." : "انضم وكن أول من ينشر."} />
            )}
            <div className="space-y-5">
              {items.map(item => (
                <PostCard key={item.post.id} item={item} />
              ))}
            </div>
            {posts.hasNextPage && (
              <div className="flex justify-center">
                <button type="button" onClick={() => void posts.fetchNextPage()} disabled={posts.isFetchingNextPage} className={ghostButtonClass}>
                  {posts.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />}
                  عرض المزيد
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </LammaLayout>
  );
}
