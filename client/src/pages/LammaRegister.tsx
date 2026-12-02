import { useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Home, UserPlus, Loader2, BadgeCheck } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaShell } from "./LammaLogin";

export default function LammaRegister() {
  const [, navigate] = useLocation();
  const { isAuthenticated } = useLammaAuth();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);

  const registerMutation = lammaTrpc.lamma.auth.register.useMutation({
    onSuccess: () => {
      toast.success("أُنجح إنشاء حسابك في لمة!");
      navigate("/lamma");
    },
    onError: err => toast.error(err.message || "فشل إنشاء الحساب"),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || !password || password.length < 6) {
      toast.error("أكمل الحقول المطلوبة (كلمة المرور 6 أحرف على الأقل)");
      return;
    }
    if (password !== confirm) {
      toast.error("كلمتا المرور غير متطابقتين");
      return;
    }
    registerMutation.mutate({
      username: username.trim(),
      displayName: displayName.trim(),
      email: email.trim() || null,
      password,
    });
  };

  if (isAuthenticated) {
    return (
      <LammaShell>
        <div className="mx-auto max-w-md text-center">
          <div className="rounded-3xl border border-white/10 bg-[#090b28]/70 p-8 backdrop-blur-xl shadow-2xl shadow-black/30">
            <p className="text-white text-lg font-bold">أنت مسجّل بالفعل</p>
            <Link href="/lamma" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#222590] px-5 py-3 font-bold text-[#FFD015] transition hover:bg-[#2a2ea8]">
              اذهب إلى الرئيسية
            </Link>
          </div>
        </div>
      </LammaShell>
    );
  }

  return (
    <LammaShell>
      <div className="mx-auto w-full max-w-md px-4">
        <div className="mb-8 text-center">
          <Link href="/lamma" className="inline-flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2 text-sm font-bold text-white/80 backdrop-blur-md transition hover:bg-white/10">
            <Home className="h-4 w-4" />
            الرئيسية
          </Link>
        </div>

        <div className="rounded-3xl border border-[#FFD015]/15 bg-[#090b28]/70 p-8 shadow-2xl shadow-black/30 backdrop-blur-xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#222590] to-[#14165c] shadow-lg shadow-[#222590]/40">
              <UserPlus className="h-8 w-8 text-[#FFD015]" />
            </div>
            <h1 className="text-2xl font-black text-white">إنشاء حساب في لمة</h1>
            <p className="mt-2 text-sm text-white/60">انضم للمجتمع العراقي داخل قناة سي بلس</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">اسم المستخدم <span className="text-white/40 font-normal">(بالإنجليزية)</span></label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                dir="ltr"
                placeholder="username"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
              <p className="mt-1 text-xs text-white/40">أحرف إنجليزية وأرقام وشرطة سفلية فقط (3-30)</p>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">الاسم الظاهر</label>
              <input
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="اسمك أو اسمك الحركي"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">البريد الإلكتروني <span className="text-white/40 font-normal">(اختياري)</span></label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                dir="ltr"
                placeholder="example@mail.com"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">كلمة المرور</label>
              <input
                type={showPass ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="6 أحرف على الأقل"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">تأكيد كلمة المرور</label>
              <input
                type={showPass ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="أعد كتابة كلمة المرور"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
              <button type="button" onClick={() => setShowPass(!showPass)} className="mt-1.5 text-xs font-bold text-[#FFD015] hover:text-[#FFD015]/80">
                {showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              </button>
            </div>

            <button
              type="submit"
              disabled={registerMutation.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3.5 font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] hover:shadow-[#FFD015]/20 active:scale-[0.97] disabled:opacity-60"
            >
              {registerMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserPlus className="h-5 w-5" />}
              إنشاء الحساب
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-[#FFD015]/15 bg-[#FFD015]/5 p-3 text-center text-xs leading-relaxed text-white/70">
            <BadgeCheck className="mx-auto mb-1 h-4 w-4 text-[#FFD015]" />
            حساب قناة سي بلس الرسمي موثّق بالعلامة الذهبية. بقية المستخدمين يمكنهم طلب التوثيق وستحصل حساباتهم على العلامة الزرقاء.
          </div>

          <p className="mt-6 text-center text-sm text-white/60">
            لديك حساب بالفعل؟{" "}
            <Link href="/lamma/login" className="font-black text-[#FFD015] hover:underline">
              سجّل دخولك
            </Link>
          </p>
        </div>
      </div>
    </LammaShell>
  );
}
