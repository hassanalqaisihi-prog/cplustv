import { Link } from "wouter";
import { Building2, Hash, Heart, Newspaper, PenLine, UserPlus, Users } from "lucide-react";
import { lammaTrpc } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { PostCard } from "@/components/lamma/PostCard";
import { EmptyState, ErrorState, PageTitle, Panel, SkeletonList } from "@/components/lamma/LammaUi";

export default function LammaDigest() {
  const digest = lammaTrpc.lammaSocial.explore.digest.useQuery(undefined, { staleTime: 60_000 });
  const data = digest.data;
  const today = new Date().toLocaleDateString("ar-IQ", { weekday: "long", day: "numeric", month: "long" });

  const stats = data
    ? [
        { label: "منشور جديد", value: data.postsCount, Icon: PenLine },
        { label: "كاتب نشط", value: data.activeAuthors, Icon: Users },
        { label: "تفاعل", value: data.interactions, Icon: Heart },
        { label: "عضو جديد", value: data.newMembers, Icon: UserPlus },
      ]
    : [];

  return (
    <LammaLayout>
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-20">
        <PageTitle Icon={Newspaper} title="ملخص اليوم" subtitle={`${today} — أهم ما جرى في لمّة خلال آخر 24 ساعة.`} />

        {digest.isLoading && <SkeletonList count={2} />}
        {digest.isError && <ErrorState message={digest.error.message} onRetry={() => void digest.refetch()} />}

        {data && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map(({ label, value, Icon }) => (
                <Panel key={label} className="p-4 text-center">
                  <Icon className="mx-auto mb-2 h-5 w-5 text-[#FFD015]" />
                  <p className="text-2xl font-black tabular-nums text-white">{value.toLocaleString("ar-IQ")}</p>
                  <p className="text-xs font-bold text-white/50">{label}</p>
                </Panel>
              ))}
            </div>

            {(data.tags.length > 0 || data.activeCommunities.length > 0) && (
              <Panel className="space-y-4 p-5">
                {data.tags.length > 0 && (
                  <div>
                    <h2 className="mb-2 text-sm font-black text-white/90">وسوم اليوم</h2>
                    <div className="flex flex-wrap gap-2">
                      {data.tags.map(tag => (
                        <Link
                          key={tag.tag}
                          href={`/lamma/tag/${encodeURIComponent(tag.tag)}`}
                          className="flex items-center gap-1 rounded-full bg-white/6 px-3 py-1.5 text-xs font-black text-sky-300 transition hover:bg-white/12"
                        >
                          <Hash className="h-3 w-3" />
                          {tag.tag}
                          <span className="text-white/40">· {tag.posts}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                {data.activeCommunities.length > 0 && (
                  <div>
                    <h2 className="mb-2 text-sm font-black text-white/90">مجتمعات نشطة</h2>
                    <div className="flex flex-wrap gap-2">
                      {data.activeCommunities.map(c => (
                        <Link
                          key={c.slug}
                          href={`/lamma/c/${c.slug}`}
                          className="flex items-center gap-1.5 rounded-full bg-white/6 px-3 py-1.5 text-xs font-black text-[#FFD015] transition hover:bg-white/12"
                        >
                          <Building2 className="h-3 w-3" />
                          {c.name}
                          <span className="text-white/40">· {c.posts} منشور</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </Panel>
            )}

            <h2 className="px-1 text-sm font-black text-white/90">أبرز منشورات اليوم</h2>
            {data.highlights.length === 0 ? (
              <EmptyState Icon={Newspaper} title="يوم هادئ في لمّة" hint="لم يُنشر شيء خلال آخر 24 ساعة. ابدأ أنت الحديث." />
            ) : (
              <div className="space-y-5">
                {data.highlights.map(item => (
                  <PostCard key={item.post.id} item={{ post: item.post, user: item.user }} />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </LammaLayout>
  );
}
