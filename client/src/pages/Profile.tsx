/**
 * صفحة الملف الشخصي — عضو موقع CPlus TV (تسجيل محلي بدون حسابات خارجية).
 * تعرض الاسم وتاريخ التسجيل، تسمح بتغيير الاسم، وإدارة إشعارات المتصفح،
 * وإدارة تعليقات العضو على البث المباشر (تعديل/حذف).
 */
import { AvatarCircle } from "@/lib/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { Bell, BellOff, CalendarDays, Check, Loader2, LogOut, MessageSquare, Pencil, Trash2, User } from "lucide-react";

const MEMBER_KEY = "cplus_member";

type StoredMember = { memberId: string; name: string; id?: number };

function getStoredMember(): StoredMember | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(MEMBER_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw);
    if (m && typeof m.memberId === "string" && m.memberId.length >= 4) return m as StoredMember;
    return null;
  } catch {
    return null;
  }
}

export default function Profile() {
  const [stored, setStored] = useState<StoredMember | null>(() => getStoredMember());
  const [nameInput, setNameInput] = useState("");
  const [editingName, setEditingName] = useState(false);

  const memberId = stored?.memberId ?? "";
  const { data: member, isLoading: memberLoading, refetch: refetchMember } = trpc.member.get.useQuery({ memberId }, { enabled: stored !== null && memberId.length >= 4, refetchOnWindowFocus: false });
  const utils = trpc.useUtils();

  // Notification subscription state (browser Push API)
  const [pushState, setPushState] = useState<"checking" | "subscribed" | "not-subscribed" | "unsupported">("checking");
  const { data: vapidKey } = trpc.vapidPublicKey.useQuery(undefined, { refetchOnWindowFocus: false });
  const pushSubMut = trpc.savePushSubscription.useMutation({
    onSuccess: () => toast.success("تم تفعيل الإشعارات — ستتلقى إشعارًا فوريًا عند نشر أي خبر عاجل"),
    onError: () => toast.error("فشل تفعيل الإشعارات"),
  });
  const unsubMut = trpc.unsubscribePush.useMutation({
    onSuccess: () => toast.success("تم إيقاف الإشعارات"),
    onError: () => toast.error("تعذّر إيقاف الإشعارات"),
  });

  useEffect(() => {
    setNameInput(stored?.name ?? "");
  }, [stored?.name]);

  // Check current push subscription state
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const update = async () => {
      if (!("serviceWorker" in navigator) || !vapidKey) {
        setPushState("checking");
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration("/sw.js").catch(() => null);
      if (!reg) {
        setPushState("not-subscribed");
        return;
      }
      const sub = await reg.pushManager.getSubscription().catch(() => null);
      setPushState(sub ? "subscribed" : "not-subscribed");
    };
    update();
  }, [vapidKey]);

  const toB64 = (buf: ArrayBuffer) =>
    btoa(Array.from(new Uint8Array(buf)).map((b) => String.fromCharCode(b)).join(""));

  const subscribeToPush = async () => {
    if (!("serviceWorker" in navigator) || !vapidKey) return false;
    const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (!reg) return false;
    let perm: NotificationPermission | null =
      typeof Notification !== "undefined" ? Notification.permission : null;
    if (perm === "default") {
      perm = (await Notification.requestPermission().catch(() => null)) as NotificationPermission | null;
    }
    if (perm !== "granted") return false;
    try {
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        const k = existing.getKey("p256dh");
        const a = existing.getKey("auth");
        if (k && a) {
          pushSubMut.mutate({ endpoint: existing.endpoint, p256dh: toB64(k), authKey: toB64(a), userAgent: navigator.userAgent.slice(0, 500) });
        }
        setPushState("subscribed");
        return true;
      }
      const urlB64ToUint8 = (base64String: string) => {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
        const rawData = atob(base64);
        return Uint8Array.from(rawData, (ch) => ch.charCodeAt(0));
      };
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8(vapidKey),
      });
      const k = subscription.getKey("p256dh");
      const a = subscription.getKey("auth");
      if (k && a) {
        pushSubMut.mutate({ endpoint: subscription.endpoint, p256dh: toB64(k), authKey: toB64(a), userAgent: navigator.userAgent.slice(0, 500) });
      }
      setPushState("subscribed");
      return true;
    } catch {
      setPushState("not-subscribed");
      return false;
    }
  };

  const unsubscribeFromPush = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const removed = await sub.unsubscribe();
          if (removed) await unsubMut.mutateAsync({ endpoint: sub.endpoint });
        }
      }
      setPushState("not-subscribed");
    } catch {
      toast.error("تعذّر إيقاف الإشعارات");
    }
  };

  // Member name update
  const updateNameMut = trpc.member.updateName.useMutation({
    onSuccess: (res) => {
      const next = { ...(stored as StoredMember), name: res.name };
      setStored(next);
      localStorage.setItem(MEMBER_KEY, JSON.stringify(next));
      setEditingName(false);
      refetchMember();
      toast.success("تم تحديث اسمك");
    },
    onError: (e) => toast.error(e.message),
  });

  // Member's own comments
  const { data: allComments, isLoading: commentsLoading } = trpc.content.comments.list.useQuery(undefined, { refetchInterval: 15000, refetchOnWindowFocus: false });
  const myComments = useMemo(
    () => (allComments ?? []).filter((c) => c.googleSub === memberId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    [allComments, memberId],
  );

  const handleSaveName = () => {
    if (!nameInput.trim()) {
      toast.error("يرجى إدخال اسمك");
      return;
    }
    updateNameMut.mutate({ memberId, name: nameInput.trim().slice(0, 64) });
  };

  // Sign out: clear local membership
  const signOut = () => {
    localStorage.removeItem(MEMBER_KEY);
    setStored(null);
    toast.success("تم تسجيل الخروج");
  };

  // Inline edit state for comments
  const [editId, setEditId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const commentUpdateMut = trpc.content.comments.updateMine.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        toast.success("تم تحديث التعليق");
        utils.content.comments.list.invalidate();
      } else {
        toast.error("تعذّر تحديث التعليق");
      }
      setEditId(null);
    },
    onError: (e) => {
      toast.error(e.message);
      setEditId(null);
    },
  });
  const commentDeleteMut = trpc.content.comments.deleteMine.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        toast.success("تم حذف التعليق");
        utils.content.comments.list.invalidate();
      } else {
        toast.error("تعذّر حذف التعليق");
      }
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div dir="rtl" className="cplus-spatial min-h-screen bg-background text-foreground">
      <div className="container max-w-3xl py-10 px-4">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold">ملفي الشخصي</h1>
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            ← العودة للرئيسية
          </Link>
        </div>

        {!stored ? (
          <Card>
            <CardContent className="pt-8 pb-8 text-center">
              <User className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-lg mb-2">لم تقم بتسجيل الدخول</p>
              <p className="text-muted-foreground mb-6 text-sm">
                سجّل دخولك ببساطة باسم عرض فقط — بدون حسابات خارجية — لتتمكن من التعليق وتلقي الإشعارات.
              </p>
              <Button asChild>
                <Link href="/">تسجيل الدخول</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Identity card */}
            <Card className="mb-6">
              <CardHeader className="flex flex-row items-center gap-4 pb-3">
                <AvatarCircle name={member?.name ?? stored.name} size={56} />
                <div className="flex-1">
                  <CardTitle className="text-lg">{member?.name ?? stored.name}</CardTitle>
                  {member?.registeredAt ? (
                    <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" />
                      انضممت في {new Date(member.registeredAt).toLocaleDateString("ar-IQ")}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground mt-1">
                      {memberLoading ? "جارٍ التحميل..." : "عضو في قناة سي بلس الفضائية"}
                    </p>
                  )}
                </div>
                <Button variant="ghost" size="icon" onClick={signOut} title="تسجيل الخروج">
                  <LogOut className="w-4 h-4" />
                </Button>
              </CardHeader>
              <CardContent className="pt-2">
                {editingName ? (
                  <div className="flex gap-2">
                    <Input
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={64}
                      placeholder="اسمك الجديد"
                      className="max-w-xs"
                      onKeyDown={(e) => e.key === "Enter" && handleSaveName()}
                    />
                    <Button size="sm" onClick={handleSaveName} disabled={updateNameMut.isPending}>
                      {updateNameMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      حفظ
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingName(false)}>
                      إلغاء
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setEditingName(true)}>
                    <Pencil className="w-3.5 h-3.5 ml-1" />
                    تغيير اسمك
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Notifications card */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  {pushState === "subscribed" ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
                  الإشعارات
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  فعّل إشعارات المتصفح لتتلقى خبرًا فوريًا على جهازك عند نشر أي خبر عاجل أو حلقة برنامج جديدة.
                </p>
                {pushState === "checking" ? (
                  <Badge variant="secondary" className="gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    جارٍ التحقق...
                  </Badge>
                ) : pushState === "subscribed" ? (
                  <div className="flex items-center gap-3">
                    <Badge className="gap-1 bg-green-600">
                      <Bell className="w-3 h-3" />
                      الإشعارات مفعّلة
                    </Badge>
                    <Button size="sm" variant="outline" onClick={unsubscribeFromPush} disabled={unsubMut.isPending}>
                      {unsubMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <BellOff className="w-4 h-4" />}
                      إيقاف الإشعارات
                    </Button>
                  </div>
                ) : (
                  <Button onClick={() => subscribeToPush()} disabled={pushSubMut.isPending}>
                    {pushSubMut.isPending ? <Loader2 className="w-4 h-4 animate-spin ml-1" /> : <Bell className="w-4 h-4 ml-1" />}
                    تفعيل الإشعارات
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Member comments */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  تعليقاتي على البث المباشر
                </CardTitle>
              </CardHeader>
              <CardContent>
                {commentsLoading ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">جارٍ التحميل...</p>
                ) : myComments.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">
                    لم تكتب أي تعليق بعد. يمكنك التعليق من خانة التعليقات في البث المباشر بالصفحة الرئيسية.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {myComments.map((c) => (
                      <li key={c.id} className="border rounded-lg p-3 flex items-start gap-3">
                        <AvatarCircle name={stored.name} size={32} />
                        <div className="flex-1 min-w-0">
                          {editId === c.id ? (
                            <div className="flex gap-2">
                              <Input
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                maxLength={1000}
                                className="text-sm"
                                onKeyDown={(e) => e.key === "Enter" && commentUpdateMut.mutate({ id: c.id, memberId, text: editText })}
                              />
                              <Button
                                size="sm"
                                onClick={() => commentUpdateMut.mutate({ id: c.id, memberId, text: editText })}
                                disabled={commentUpdateMut.isPending}
                              >
                                {commentUpdateMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                حفظ
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setEditId(null)}>
                                إلغاء
                              </Button>
                            </div>
                          ) : (
                            <>
                              <p className="text-sm whitespace-pre-wrap break-words">{c.text}</p>
                              <p className="text-[11px] text-muted-foreground mt-1">
                                {new Date(c.createdAt).toLocaleString("ar-IQ")}
                              </p>
                            </>
                          )}
                        </div>
                        {editId !== c.id && (
                          <div className="flex gap-1 shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="w-8 h-8"
                              title="تعديل التعليق"
                              onClick={() => {
                                setEditText(c.text);
                                setEditId(c.id);
                              }}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="icon" variant="ghost" className="w-8 h-8 text-destructive" title="حذف التعليق">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>حذف التعليق؟</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    لا يمكن التراجع عن هذا الإجراء. سيتم حذف التعليق نهائيًا من البث المباشر.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                  <AlertDialogAction
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    onClick={() => commentDeleteMut.mutate({ id: c.id, memberId })}
                                  >
                                    {commentDeleteMut.isPending ? "جارٍ الحذف..." : "نعم، احذف"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
