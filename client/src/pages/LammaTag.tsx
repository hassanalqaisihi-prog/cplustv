import { useMemo } from "react";
import { useParams } from "wouter";
import { Hash } from "lucide-react";
import { extractHashtags, normalizeHashtag } from "@shared/lammaSocial";
import { lammaTrpc } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { PostCard } from "@/components/lamma/PostCard";
import { EmptyState, ErrorState, PageTitle, SkeletonList } from "@/components/lamma/LammaUi";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function LammaTag() {
  const params = useParams<{ tag: string }>();
  const tag = normalizeHashtag(safeDecode(params.tag ?? ""));
  const valid = tag.length >= 2 && tag.length <= 30;
  const query = lammaTrpc.lamma.posts.search.useQuery({ q: `#${tag}` }, { enabled: valid });
  // البحث النصي يطابق جزء الكلمة؛ نُبقي المنشورات التي تحمل الوسم نفسه تماماً.
  const posts = useMemo(
    () => (query.data?.posts ?? []).filter(item => extractHashtags(item.post.text).includes(tag)),
    [query.data, tag],
  );

  return (
    <LammaLayout>
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-20">
        <PageTitle
          Icon={Hash}
          title={valid ? `#${tag}` : "وسم غير صالح"}
          subtitle={valid && query.data ? `${posts.length} منشور يحمل هذا الوسم` : undefined}
        />
        {!valid && <EmptyState Icon={Hash} title="هذا الوسم غير صالح" hint="الوسم من حرفين إلى 30 حرفاً، بحروف وأرقام فقط." />}
        {valid && query.isLoading && <SkeletonList />}
        {valid && query.isError && <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />}
        {valid && query.data && posts.length === 0 && (
          <EmptyState Icon={Hash} title="لا منشورات بهذا الوسم بعد" hint={`اكتب #${tag} في منشورك لتبدأ الحديث.`} />
        )}
        <div className="space-y-5">
          {posts.map(item => (
            <PostCard key={item.post.id} item={item} />
          ))}
        </div>
      </main>
    </LammaLayout>
  );
}
