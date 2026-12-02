import { useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Home, KeyRound, Loader2, ShieldAlert, CheckCircle2 } from "lucide-react";
import { lammaTrpc } from "@/lib/lamma/trpc";
import { LammaShell } from "./LammaLogin";

export default function LammaReset() {
  const [, navigate] = useLocation();
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savedCode, setSavedCode] = useState<string | null>(null);

  const requestResetMutation = lammaTrpc.lamma.auth.requestReset.useMutation({
    onSuccess: data => {
      if (!data.recoveryCode) {
        toast.error(data.hint || "تعذر إيجاد حساب يطابق البيانات المقدمة");
        return;
      }
      setSavedCode(data.recoveryCode);
      setStep(2);
      toast.success("تم إنشاء رمز الاستعادة — احفظه الآن!");
    },
    onError: err => toast.error(err.message || "حدث خطأ، حاول مجددًا"),
  });

  const confirmResetMutation = lammaTrpc.lamma.auth.confirmReset.useMutation({
    onSuccess: () => {
      toast.success("تم تغيير كلمة المرور بنجاح!");
      navigate("/lamma/login");
    },
    onError: err => toast.error(err.message || "الرمز غير صحيح أو منتهي"),
  });

  const handleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !email.trim()) {
      toast.error("أكمل اسم المستخدم والبريد الإلكتروني");
      return;
    }
    requestResetMutation.mutate({ username: username.trim(), email: email.trim() });
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryCode.trim() || !newPassword) {
      toast.error("أكمل الرمز وكلمة المرور الجديدة");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("كلمة المرور 6 أحرف على الأقل");
      return;
    }
    confirmResetMutation.mutate({ username: username.trim(), recoveryCode: recoveryCode.trim(), newPassword });
  };

  return (
    <LammaShell>
      <div className="mx-auto w-full max-w-md px-4">
        <div className="mb-8 text-center">
          <Link href="/lamma/login" className="inline-flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2 text-sm font-bold text-white/80 backdrop-blur-md transition hover:bg-white/10">
            <Home className="h-4 w-4" />
            العودة لتسجيل الدخول
          </Link>
        </div>

        {step === 1 ? (
          <div className="rounded-3xl border border-[#FFD015]/15 bg-[#090b28]/70 p-8 shadow-2xl shadow-black/30 backdrop-blur-xl">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#222590] to-[#14165c] shadow-lg shadow-[#222590]/40">
                <KeyRound className="h-8 w-8 text-[#FFD015]" />
              </div>
              <h1 className="text-2xl font-black text-white">استعادة كلمة المرور</h1>
              <p className="mt-2 text-sm text-white/60">أدخل اسم المستخدم والبريد الإلكتروني المسجل في حسابك</p>
            </div>

            <form onSubmit={handleRequest} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-white/80">اسم المستخدم</label>
                <input
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  dir="ltr"
                  placeholder="username"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-white/80">البريد الإلكتروني</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  dir="ltr"
                  placeholder="example@email.com"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
                />
              </div>

              <button
                type="submit"
                disabled={requestResetMutation.isPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3.5 font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] hover:shadow-[#FFD015]/20 active:scale-[0.97] disabled:opacity-60"
              >
                {requestResetMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <KeyRound className="h-5 w-5" />}
                إنشاء رمز الاستعادة
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            {savedCode && (
              <div className="rounded-3xl border-2 border-[#FFD015]/60 bg-[#FFD015]/10 p-6 text-center shadow-xl shadow-[#FFD015]/10">
                <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-[#FFD015]" />
                <p className="mb-1 text-sm font-black text-[#FFD015]">احفظ هذا الرمز الآن!</p>
                <p className="font-mono text-4xl font-black tracking-widest text-white">{savedCode}</p>
                <p className="mt-2 text-xs text-white/70">يظهر مرة واحدة فقط وينتهي خلال 15 دقيقة</p>
              </div>
            )}
            <div className="rounded-3xl border border-[#FFD015]/15 bg-[#090b28]/70 p-8 shadow-2xl shadow-black/30 backdrop-blur-xl">
              <div className="mb-6 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#222590] to-[#14165c] shadow-lg shadow-[#222590]/40">
                  <CheckCircle2 className="h-8 w-8 text-[#FFD015]" />
                </div>
                <h1 className="text-2xl font-black text-white">تغيير كلمة المرور</h1>
                <p className="mt-2 text-sm text-white/60">أدخل الرمز الذي حفظته وكلمة مرور جديدة</p>
              </div>

              <form onSubmit={handleConfirm} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-white/80">رمز الاستعادة</label>
                  <input
                    type="text"
                    value={recoveryCode}
                    onChange={e => setRecoveryCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    dir="ltr"
                    placeholder="123456"
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-center font-mono text-xl tracking-widest text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-white/80">كلمة المرور الجديدة</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/30 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/25"
                  />
                  <p className="mt-1.5 text-xs text-white/50">6 أحرف على الأقل</p>
                </div>

                <button
                  type="submit"
                  disabled={confirmResetMutation.isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3.5 font-black text-[#FFD015] shadow-lg shadow-[#222590]/40 transition hover:from-[#2a2ea8] hover:shadow-[#FFD015]/20 active:scale-[0.97] disabled:opacity-60"
                >
                  {confirmResetMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                  تغيير كلمة المرور
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </LammaShell>
  );
}
