import { useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Loader2, Plus, Search, UsersRound } from "lucide-react";
import { LAMMA_COMMUNITY_CATEGORIES, LAMMA_COMMUNITY_CATEGORY_LABELS, type LammaCommunityCategory } from "@shared/lammaSocial";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { Chip, EmptyState, ErrorState, PageTitle, Panel, SkeletonList, ghostButtonClass, inputClass, primaryButtonClass } from "@/components/lamma/LammaUi";

export function JoinCommunityButton({ communityId, joined, isOwner }: { communityId: number; joined: boolean; isOwner: boolean }) {
  const { isAuthenticated } = useLammaAuth();
  const [, navigate] = useLocation();
  const utils = lammaTrpc.useUtils();
  const mutation = lammaTrpc.lammaSocial.communities.toggleMembership.useMutation({
    onSuccess: result => {
      toast.success(result.joined ? "انضممت إلى المجتمع" : "غادرت المجتمع");
      void utils.lammaSocial.communities.invalidate();
      void utils.lammaSocial.feed.list.invalidate();
    },
    onError: err => toast.error(err.message),
  });
  if (isOwner) {
    return <span className="rounded-full bg-[#FFD015]/15 px-4 py-1.5 text-xs font-black text-[#FFD015]">مالك</span>;
  }
  return (
    <button
      type="button"
      disabled={mutation.isPending}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        if (!isAuthenticated) {
          toast.error("يجب تسجيل الدخول في لمة أولًا");
          navigate("/lamma/login");
          return;
        }
        mutation.mutate({ communityId });
      }}
      className={`rounded-full px-4 py-1.5 text-xs font-black transition active:scale-95 disabled:opacity-60 ${
        joined
          ? "border border-white/15 text-white/70 hover:border-red-400/40 hover:text-red-300"
          : "bg-gradient-to-br from-[#222590] to-[#14165c] text-[#FFD015] hover:from-[#2a2ea8]"
      }`}
    >
      {mutation.isPending ? "..." : joined ? "مغادرة" : "انضمام"}
    </button>
  );
}

function CreateCommunityDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [, navigate] = useLocation();
  const utils = lammaTrpc.useUtils();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<LammaCommunityCategory>("tech");
  const mutation = lammaTrpc.lammaSocial.communities.create.useMutation({
    onSuccess: result => {
      toast.success("أُنشئ المجتمع");
      void utils.lammaSocial.communities.invalidate();
      onOpenChange(false);
      setName("");
      setSlug("");
      setDescription("");
      navigate(`/lamma/c/${result.slug}`);
    },
    onError: err => toast.error(err.message),
  });
  const slugValid = /^[a-zA-Z0-9-]*$/.test(slug);
  const canSubmit = name.trim().length >= 3 && slugValid && !mutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md"
        style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}
      >
        <DialogHeader>
          <DialogTitle className="text-right font-black text-white">مجتمع جديد</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={event => {
            event.preventDefault();
            if (!canSubmit) return;
            mutation.mutate({ name: name.trim(), description: description.trim() || null, category, slug: slug.trim() || null });
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-white/60">اسم المجتمع</span>
            <input value={name} onChange={e => setName(e.target.value.slice(0, 60))} placeholder="مثال: مصوّرو بغداد" className={inputClass} required minLength={3} />
          </label>
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-white/60">التصنيف</span>
            <div className="flex flex-wrap gap-1.5">
              {LAMMA_COMMUNITY_CATEGORIES.map(key => (
                <Chip key={key} active={category === key} onClick={() => setCategory(key)}>
                  {LAMMA_COMMUNITY_CATEGORY_LABELS[key]}
                </Chip>
              ))}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-white/60">الوصف (اختياري)</span>
            <textarea value={description} onChange={e => setDescription(e.target.value.slice(0, 500))} rows={3} placeholder="عمّ يتحدث هذا المجتمع؟" className={`${inputClass} resize-none`} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-white/60">رابط المجتمع بالإنجليزية (اختياري)</span>
            <input value={slug} onChange={e => setSlug(e.target.value.slice(0, 40))} dir="ltr" placeholder="baghdad-photographers" className={inputClass} aria-invalid={!slugValid} />
            {!slugValid && <span className="block text-xs text-red-300">أحرف إنجليزية وأرقام وشرطة فقط.</span>}
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className={ghostButtonClass} onClick={() => onOpenChange(false)}>إلغاء</button>
            <button type="submit" disabled={!canSubmit} className={primaryButtonClass}>
              {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              إنشاء
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function LammaCommunities() {
  const { isAuthenticated } = useLammaAuth();
  const [, navigate] = useLocation();
  const [category, setCategory] = useState<LammaCommunityCategory | null>(null);
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const list = lammaTrpc.lammaSocial.communities.list.useQuery({ category, q: q.trim() || null, mine: mine || undefined });
  const communities = list.data?.communities ?? [];

  const openCreate = () => {
    if (!isAuthenticated) {
      toast.error("يجب تسجيل الدخول في لمة أولًا");
      navigate("/lamma/login");
      return;
    }
    setCreateOpen(true);
  };

  return (
    <LammaLayout>
      <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-20">
        <PageTitle
          Icon={UsersRound}
          title="المجتمعات"
          subtitle="مساحات متخصصة تجمعك بمن يشاركونك الاهتمام: انضم، انشر، وناقش."
          action={
            <button type="button" onClick={openCreate} className={`${primaryButtonClass} shrink-0`}>
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">مجتمع جديد</span>
            </button>
          }
        />

        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" />
          <input value={q} onChange={e => setQ(e.target.value.slice(0, 60))} placeholder="ابحث عن مجتمع..." className={`${inputClass} pr-12`} />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Chip active={category === null && !mine} onClick={() => { setCategory(null); setMine(false); }}>الكل</Chip>
          {isAuthenticated && <Chip active={mine} onClick={() => { setMine(v => !v); setCategory(null); }}>مجتمعاتي</Chip>}
          {LAMMA_COMMUNITY_CATEGORIES.map(key => (
            <Chip key={key} active={category === key} onClick={() => { setCategory(key); setMine(false); }}>
              {LAMMA_COMMUNITY_CATEGORY_LABELS[key]}
            </Chip>
          ))}
        </div>

        {list.isLoading && <SkeletonList count={4} height="h-24" />}
        {list.isError && <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />}
        {list.data && communities.length === 0 && (
          <EmptyState
            Icon={UsersRound}
            title={mine ? "لم تنضم إلى أي مجتمع بعد" : q.trim() ? "لا مجتمعات تطابق بحثك" : "لا مجتمعات في هذا التصنيف بعد"}
            hint="كن المؤسِّس: أنشئ مجتمعاً وادعُ من يشاركك الاهتمام."
            action={
              <button type="button" onClick={openCreate} className={primaryButtonClass}>
                <Plus className="h-4 w-4" />
                أنشئ مجتمعاً
              </button>
            }
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {communities.map(c => (
            <Link key={c.id} href={`/lamma/c/${c.slug}`} className="group block">
              <Panel className="h-full overflow-hidden transition duration-200 group-hover:-translate-y-0.5 group-hover:border-[#FFD015]/30 group-hover:shadow-xl group-hover:shadow-[#222590]/30">
                {c.coverImage ? (
                  <img src={c.coverImage} alt="" loading="lazy" className="h-16 w-full object-cover" />
                ) : (
                  <div aria-hidden className="h-16" style={{ background: "linear-gradient(120deg,#222590 0%,#14165c 55%,rgba(255,208,21,0.35) 130%)" }} />
                )}
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate font-black text-white group-hover:text-[#FFD015]">{c.name}</h2>
                      <p className="text-xs font-bold text-white/45">{LAMMA_COMMUNITY_CATEGORY_LABELS[c.category]}</p>
                    </div>
                    <JoinCommunityButton communityId={c.id} joined={c.joined} isOwner={c.isOwner} />
                  </div>
                  {c.description && <p className="line-clamp-2 text-sm leading-relaxed text-white/60">{c.description}</p>}
                  <p className="text-xs text-white/40">
                    {c.membersCount.toLocaleString("ar-IQ")} عضو · {c.postsCount.toLocaleString("ar-IQ")} منشور
                  </p>
                </div>
              </Panel>
            </Link>
          ))}
        </div>
      </main>
      <CreateCommunityDialog open={createOpen} onOpenChange={setCreateOpen} />
    </LammaLayout>
  );
}
