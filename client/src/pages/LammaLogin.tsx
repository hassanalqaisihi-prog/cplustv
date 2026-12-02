import { useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Home, LogIn, Loader2 } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";

export default function LammaLogin() {
  const [, navigate] = useLocation();
  const { isAuthenticated } = useLammaAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const loginMutation = lammaTrpc.lamma.auth.login.useMutation({
    onSuccess: () => {
      toast.success("مرحبًا بك في لمة!");
      navigate("/lamma");
    },
    onError: err => toast.error(err.message || "فشل تسجيل الدخول"),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error("أكمل الحقول المطلوبة");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  if (isAuthenticated) {
    return (
      <LammaShell>
        <div className="mx-auto max-w-md text-center">
          <div className="rounded-3xl border border-white/10 bg-[#090b28]/70 p-8 backdrop-blur-xl shadow-2xl shadow-black/30">
            <p className="text-white text-lg font-bold">أنت مسجّل دخول بالفعل في لمة</p>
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
              <LogIn className="h-8 w-8 text-[#FFD015]" />
            </div>
            <h1 className="text-2xl font-black text-white">تسجيل الدخول إلى لمة</h1>
            <p className="mt-2 text-sm text-white/60">المجتمع العراقي داخل قناة سي بلس</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">اسم المستخدم</label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                dir="ltr"
                placeholder="username"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold text-white/80">كلمة المرور</label>
              <input
                type={showPass ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
              />
              <button type="button" onClick={() => setShowPass(!showPass)} className="mt-1.5 text-xs font-bold text-[#FFD015] hover:text-[#FFD015]/80">
                {showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              </button>
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3.5 font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] hover:shadow-[#FFD015]/20 active:scale-[0.97] disabled:opacity-60"
            >
              {loginMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />}
              دخول
            </button>
          </form>

          <p className="mt-4 text-center text-sm">
            <Link href="/lamma/reset" className="font-bold text-[#FFD015]/90 hover:text-[#FFD015] hover:underline">
              نسيت كلمة المرور؟ استعدها الآن
            </Link>
          </p>
          <p className="mt-2 text-center text-sm text-white/60">
            ليس لديك حساب؟{" "}
            <Link href="/lamma/register" className="font-black text-[#FFD015] hover:underline">
              أنشئ حسابك الآن
            </Link>
          </p>
        </div>
      </div>
    </LammaShell>
  );
}

export function LammaShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      dir="rtl"
      className="relative min-h-screen overflow-hidden bg-[#07091c] text-white"
      style={{
        background: "radial-gradient(ellipse at 20% 0%, rgba(34,37,144,0.35) 0%, transparent 55%), radial-gradient(ellipse at 85% 10%, rgba(255,208,21,0.12) 0%, transparent 50%), #07091c",
      }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60" style={{ background: "radial-gradient(circle at 50% 120%, rgba(34,37,144,0.4) 0%, transparent 45%)" }} />
      <div className="relative z-10 flex min-h-screen flex-col items-center justify-center py-10">
        <h2 className="mb-2 bg-gradient-to-l from-[#FFD015] to-white bg-clip-text text-4xl font-black text-transparent">لمة</h2>
        <p className="mb-10 text-sm font-bold text-white/50">مجتمع عراقي واحد داخل قناة سي بلس</p>
        {children}
      </div>
    </div>
  );
}
