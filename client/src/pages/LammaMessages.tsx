import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "wouter";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import { ArrowRight, MessageCircle, Send, UserPlus, Sparkles, Clock, CheckCircle2, Mic, Square, Trash2, Music, Settings, LayoutGrid, Users, Plus, X, BarChart3, Reply, SmilePlus, ListFilter, Search, Pencil, Pin, MoreHorizontal, ChevronLeft, ChevronRight, FileText, Palette, Moon, Sun, Copy, Share2, Download, FileDown } from "lucide-react";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { LammaAvatar, formatTimeAgo, VerifiedBadge } from "@/components/lamma/LammaShared";
import { WaveformPlayer } from "@/components/lamma/WaveformPlayer";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CHAT_ACCENT_STORAGE_KEY, CHAT_MODE_STORAGE_KEY, DEFAULT_CHAT_ACCENT, getBoundedSearchIndex, getDraftStorageKey, getLastChatStorageValue, getReceiptLabel, getTargetMessageDomId, isShortcutForReply, isShortcutForSearch, normalizeChatAccent, normalizeChatMode, DEFAULT_VOICE_LANGUAGE, VOICE_LANGUAGE_STORAGE_KEY, getExportFileName, normalizeVoiceLanguage, type VoiceLanguage } from "./lammaMessageUx";

function downloadTextFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildSummaryExportText(summary: string, label: string) {
  return `Lamma — ملخص المحادثة\\n${label}\\n${"-".repeat(36)}\\n${summary.trim()}\\n`;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const value = String(text ?? "");
  const needle = query.trim();
  if (!needle) return <>{value}</>;
  const parts = value.split(new RegExp(`(${needle.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")})`, "ig"));
  return <>{parts.map((part, index) => part.toLowerCase() === needle.toLowerCase() ? <mark key={index} className="rounded bg-[#FFD015]/35 px-0.5 text-[#FFF2a6]">{part}</mark> : <span key={index}>{part}</span>)}</>;
}

function useUserIdByUsername(username: string): number | null {
  const { data } = lammaTrpc.lamma.users.search.useQuery({ q: username }, { enabled: username.trim().length >= 1 });
  const found = (data?.users ?? []).find(u => u.username.toLowerCase() === username.toLowerCase());
  return found?.id ?? null;
}

export default function LammaMessages() {
  const { user, isAuthenticated } = useLammaAuth();
  const [, navigate] = useLocation();
  const [params] = useSearchParams();
  const withUsername = params.get("with") ?? "";
  const peerIdFromQuery = useUserIdByUsername(withUsername);

  const [selectedPeerId, setSelectedPeerId] = useState<number | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const peerId = selectedPeerId ?? peerIdFromQuery ?? null;
  const groupId = selectedGroupId;
  const [draft, setDraft] = useState("");
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sending, setSending] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [replyTarget, setReplyTarget] = useState<any | null>(null);
  const [pollsOpen, setPollsOpen] = useState(false);
  const [pollTab, setPollTab] = useState<"active" | "past">("active");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [voiceSummaryTarget, setVoiceSummaryTarget] = useState<any | null>(null);
  const [voiceSummaryOpen, setVoiceSummaryOpen] = useState(false);
  const [pinSortBy, setPinSortBy] = useState<"date" | "creator">("date");
  const [pinSortOrder, setPinSortOrder] = useState<"asc" | "desc">("desc");
  const [pinCreatorId, setPinCreatorId] = useState<number | undefined>();
  const [pinTargetType, setPinTargetType] = useState<"message" | "poll" | undefined>();
  const [highlightedMessageId, setHighlightedMessageId] = useState<number | null>(null);
  const [translationLanguage, setTranslationLanguage] = useState("العربية");
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [smartReplies, setSmartReplies] = useState<{ messageId: number; items: string[] } | null>(null);
  const [voiceTranscripts, setVoiceTranscripts] = useState<Record<number, string>>({});
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(() => typeof window === "undefined" ? DEFAULT_VOICE_LANGUAGE : normalizeVoiceLanguage(localStorage.getItem(VOICE_LANGUAGE_STORAGE_KEY)));
  const [themePanelOpen, setThemePanelOpen] = useState(false);
  const [chatMode, setChatMode] = useState<"dark" | "soft">(() => typeof window === "undefined" ? "dark" : normalizeChatMode(localStorage.getItem(CHAT_MODE_STORAGE_KEY)));
  const [chatAccent, setChatAccent] = useState(() => typeof window === "undefined" ? DEFAULT_CHAT_ACCENT : normalizeChatAccent(localStorage.getItem(CHAT_ACCENT_STORAGE_KEY)));
  const [lastChatKey, setLastChatKey] = useState<string | null>(() => typeof window === "undefined" ? null : localStorage.getItem("lamma:last-chat"));

  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const uploadMut = lammaTrpc.lamma.posts.uploadMedia.useMutation();
  const uploadMedia = async (file: File) => {
    const base64 = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.readAsDataURL(file);
    });
    return await uploadMut.mutateAsync({ base64, mimeType: file.type });
  };

  const { data: convos, isPending: convosPending } = lammaTrpc.lamma.messages.conversations.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15_000,
  });

  const { data: searchResults, isPending: searchPending } = lammaTrpc.lamma.users.search.useQuery(
    { q },
    { enabled: newChatOpen && q.trim().length >= 1 },
  );

  const { data: thread } = lammaTrpc.lamma.messages.thread.useQuery(
    { peerId: peerId ?? 0 },
    { enabled: isAuthenticated && peerId !== null && groupId === null, refetchInterval: 3000 },
  );

  const { data: groupThread } = lammaTrpc.lamma.messages.groupThread.useQuery(
    { groupId: groupId ?? 0 },
    { enabled: isAuthenticated && groupId !== null, refetchInterval: 3000 },
  );

  const { data: presence } = lammaTrpc.lamma.messages.getPresence.useQuery(
    { peerId: peerId ?? 0 },
    { enabled: isAuthenticated && peerId !== null && groupId === null, refetchInterval: 3000 },
  );

  const { data: summaryData } = lammaTrpc.lamma.messages.getSummary.useQuery(
    { peerId: peerId ?? undefined, groupId: groupId ?? undefined },
    { enabled: isAuthenticated && (peerId !== null || groupId !== null) }
  );

  const { data: groupPolls = [], isPending: groupPollsPending } = (lammaTrpc.lamma.messages as any).listGroupPolls.useQuery(
    { groupId: groupId ?? 0 },
    { enabled: isAuthenticated && groupId !== null && pollsOpen, refetchInterval: 5000 },
  );

  const { data: groupMembers } = (lammaTrpc.lamma.messages as any).getGroupMembers.useQuery(
    { groupId: groupId ?? 0 },
    { enabled: isAuthenticated && groupId !== null }
  );

  const { data: messageSearch, isPending: messageSearchPending } = (lammaTrpc.lamma.messages as any).search.useQuery(
    { peerId: groupId === null ? peerId ?? undefined : undefined, groupId: groupId ?? undefined, query: searchQuery.trim() },
    { enabled: searchOpen && searchQuery.trim().length > 0 && (peerId !== null || groupId !== null) }
  );
  const searchItems = (messageSearch?.items ?? []) as any[];
  useEffect(() => { setSearchIndex(0); }, [searchQuery, searchItems.length]);

  const { data: pinnedData } = (lammaTrpc.lamma.messages as any).pins.useQuery(
    { groupId: groupId ?? 0, sortBy: pinSortBy, sortOrder: pinSortOrder, creatorId: pinCreatorId, targetType: pinTargetType },
    { enabled: isAuthenticated && groupId !== null, refetchInterval: 5000 }
  );

  const markPinReadMut = (lammaTrpc.lamma.messages as any).markPinRead.useMutation({
    onSuccess: () => void (utils.lamma.messages as any).pins.invalidate(),
    onError: (error: { message?: string }) => toast.error(error.message || "تعذر تحديث حالة القراءة"),
  });

  const addMemberMut = (lammaTrpc.lamma.messages as any).addGroupMember.useMutation({
    onSuccess: () => {
      toast.success("تم إضافة العضو بنجاح");
      void (utils.lamma.messages as any).getGroupMembers.invalidate();
    }
  });

  const removeMemberMut = (lammaTrpc.lamma.messages as any).removeGroupMember.useMutation({
    onSuccess: () => {
      toast.success("تم إزالة العضو بنجاح");
      void (utils.lamma.messages as any).getGroupMembers.invalidate();
    }
  });

  const promoteAdminMut = (lammaTrpc.lamma.messages as any).promoteToAdmin.useMutation({
    onSuccess: () => {
      toast.success("تم ترقية العضو لمسؤول");
      void (utils.lamma.messages as any).getGroupMembers.invalidate();
    }
  });

  const summarizeMut = lammaTrpc.lamma.messages.summarizeChat.useMutation({
    onSuccess: () => {
      toast.success("تم توليد ملخص المحادثة");
      void utils.lamma.messages.getSummary.invalidate();
    }
  });

  const voiceSummaryMut = (lammaTrpc.lamma.messages as any).summarizeVoiceMessage.useMutation({
    onSuccess: () => toast.success("تم إنشاء ملخص الرسالة الصوتية"),
    onError: (error: any) => toast.error(error.message),
  });
  const updatePresenceMut = lammaTrpc.lamma.messages.updatePresence.useMutation();
  const translateMut = (lammaTrpc.lamma.messages as any).translateMessage.useMutation({
    onSuccess: (result: { messageId: number; translation: string }) => {
      setTranslations(current => ({ ...current, [result.messageId]: result.translation }));
      toast.success("تمت ترجمة الرسالة");
    },
    onError: (error: { message?: string }) => toast.error(error.message || "تعذرت الترجمة"),
  });
  const suggestRepliesMut = (lammaTrpc.lamma.messages as any).suggestReplies.useMutation({
    onSuccess: (result: { messageId: number; suggestions: string[] }) => {
      setSmartReplies({ messageId: result.messageId, items: result.suggestions });
      toast.success("تم إنشاء اقتراحات ذكية");
    },
    onError: (error: { message?: string }) => toast.error(error.message || "تعذر إنشاء الاقتراحات"),
  });

  const createPollMut = lammaTrpc.lamma.messages.createPoll.useMutation({
    onSuccess: () => {
      setPollOpen(false);
      setPollQuestion("");
      setPollOptions(["", ""]);
      toast.success("تم نشر الاستطلاع");
      void utils.lamma.messages.groupThread.invalidate();
      void utils.lamma.messages.conversations.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const votePollMut = lammaTrpc.lamma.messages.votePoll.useMutation({
    onSuccess: () => void utils.lamma.messages.groupThread.invalidate(),
    onError: error => toast.error(error.message),
  });
  const addReactionMut = lammaTrpc.lamma.messages.addReaction.useMutation({
    onSuccess: () => {
      void utils.lamma.messages.thread.invalidate();
      void utils.lamma.messages.groupThread.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const reactionChoices = ["❤️", "😂", "👏", "🔥", "😮", "👍"];

  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(() => {
      updatePresenceMut.mutate({ typingTo: null });
    }, 20000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const handleTyping = () => {
    if (!peerId) return;
    updatePresenceMut.mutate({ typingTo: peerId });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      const chunks: Blob[] = [];
      
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      
      recorder.start();
      setRecording(true);
      setRecordingTime(0);
      const timer = setInterval(() => setRecordingTime(t => t + 1), 1000);
      (recorder as any)._timer = timer;
    } catch (err) {
      toast.error("فشل الوصول إلى الميكروفون");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      clearInterval((mediaRecorderRef.current as any)._timer);
      setRecording(false);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      clearInterval((mediaRecorderRef.current as any)._timer);
    }
    setRecording(false);
    setAudioBlob(null);
  };

  const sendVoiceMessage = async () => {
    if (!audioBlob || sending || (peerId === null && groupId === null)) return;
    setSending(true);
    try {
      const file = new File([audioBlob], "voice.webm", { type: 'audio/webm' });
      const res = await uploadMedia(file);
      const sent = await sendMut.mutateAsync({
        receiverId: peerId ?? undefined,
        groupId: groupId ?? undefined,
        replyToMessageId: replyTarget?.id ?? undefined,
        mediaType: "audio",
        mediaUrl: res.url,
        mediaMeta: { duration: recordingTime },
      });
      setAudioBlob(null);
      try {
        const transcription = await voiceSummaryMut.mutateAsync({ messageId: sent.messageId, language: voiceLanguage });
        if (transcription.transcript) {
          setVoiceTranscripts(current => ({ ...current, [sent.messageId]: transcription.transcript }));
          toast.success("تم تحويل الرسالة الصوتية إلى نص");
        }
      } catch {
        toast.error("تعذر تحويل الرسالة الصوتية إلى نص، ويمكن إعادة المحاولة من زر التلخيص الصوتي");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل إرسال الرسالة الصوتية");
      setSending(false);
    }
  };

  const sendMut = lammaTrpc.lamma.messages.send.useMutation({
    onSuccess: () => {
      setDraft("");
      setReplyTarget(null);
      setSending(false);
      void utils.lamma.messages.conversations.invalidate();
      void utils.lamma.messages.thread.invalidate();
      void utils.lamma.messages.groupThread.invalidate();
      setTimeout(() => {
        scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: 'smooth' });
      }, 100);
    },
    onError: () => setSending(false),
  });

  const utils = lammaTrpc.useUtils();

  const editMessageMut = (lammaTrpc.lamma.messages as any).edit.useMutation({
    onSuccess: () => {
      setEditTarget(null);
      setEditDraft("");
      toast.success("تم تعديل الرسالة مع حفظ سجلها السابق");
      void utils.lamma.messages.thread.invalidate();
      void utils.lamma.messages.groupThread.invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const hideMessageMut = (lammaTrpc.lamma.messages as any).hide.useMutation({
    onSuccess: () => {
      toast.success("تم إخفاء الرسالة دون حذفها");
      void utils.lamma.messages.thread.invalidate();
      void utils.lamma.messages.groupThread.invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const togglePinMut = (lammaTrpc.lamma.messages as any).togglePin.useMutation({
    onSuccess: () => {
      toast.success("تم تحديث تثبيت المحتوى");
      void utils.lamma.messages.groupThread.invalidate();
      void (utils.lamma.messages as any).pins.invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const peerUser = useMemo(() => (thread?.peer ?? null) as { id: number; username: string; displayName: string; avatarUrl: string | null; verified: string | null } | null, [thread]);
  const draftKey = getDraftStorageKey({ peerId, groupId });
  useEffect(() => {
    if (!draftKey || typeof window === "undefined") return;
    setDraft(localStorage.getItem(draftKey) ?? "");
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || typeof window === "undefined") return;
    if (draft.trim()) localStorage.setItem(draftKey, draft);
    else localStorage.removeItem(draftKey);
  }, [draft, draftKey]);
  useEffect(() => {
    if (peerId === null && groupId === null) return;
    const key = getLastChatStorageValue({ peerId, groupId });
    if (!key) return;
    setLastChatKey(key);
    if (typeof window !== "undefined") localStorage.setItem("lamma:last-chat", key);
  }, [peerId, groupId]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(CHAT_MODE_STORAGE_KEY, chatMode);
    localStorage.setItem(CHAT_ACCENT_STORAGE_KEY, normalizeChatAccent(chatAccent));
    localStorage.setItem(VOICE_LANGUAGE_STORAGE_KEY, voiceLanguage);
  }, [chatMode, chatAccent, voiceLanguage]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (isShortcutForSearch(event)) {
        event.preventDefault();
        if (peerId !== null || groupId !== null) setSearchOpen(true);
      }
      if (isShortcutForReply(event) && replyTarget) {
        event.preventDefault();
        document.getElementById("lamma-composer")?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [peerId, groupId]);
  useEffect(() => () => { if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current); }, []);

  const navigateToMessage = (messageId: number) => {
    setHighlightedMessageId(messageId);
    requestAnimationFrame(() => document.getElementById(getTargetMessageDomId(messageId))?.scrollIntoView({ behavior: "smooth", block: "center" }));
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightedMessageId(null), 1600);
  };
  const currentGroup = groupThread?.group;
  const currentMessages = groupId ? groupThread?.messages : thread?.messages;
  useEffect(() => {
    if (!currentMessages?.length) return;
    const persistedTranscripts = currentMessages.reduce<Record<number, string>>((result, message: any) => {
      const meta = message.mediaMeta && typeof message.mediaMeta === "object" && !Array.isArray(message.mediaMeta) ? message.mediaMeta : null;
      if (message.mediaType === "audio" && typeof meta?.transcript === "string" && meta.transcript.trim()) {
        result[message.id] = meta.transcript;
      }
      return result;
    }, {});
    if (Object.keys(persistedTranscripts).length) {
      setVoiceTranscripts(current => ({ ...persistedTranscripts, ...current }));
    }
  }, [currentMessages]);
  const chatSurfaceStyle = { backgroundColor: chatMode === "dark" ? "rgba(7, 9, 28, 0.62)" : "rgba(38, 31, 56, 0.72)", borderColor: `${chatAccent}66` };
  const chatHeaderStyle = { backgroundColor: chatMode === "dark" ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.12)", borderColor: `${chatAccent}44` };
  const accentButtonStyle = { backgroundColor: `${chatAccent}22`, color: chatAccent };
  const accentChoices = ["#222590", "#7c3aed", "#0f766e", "#b45309", "#be185d"];
  const summaryLabel = currentGroup?.name ?? peerUser?.displayName ?? peerUser?.username ?? "lamma-chat";
  const summaryText = summaryData?.summary?.summary?.trim() ?? "";
  const copyText = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMessage);
    } catch {
      toast.error("تعذر النسخ من المتصفح");
    }
  };
  const shareText = async (text: string, title: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        toast.success("تمت مشاركة النص");
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyText(text, "لا تتوفر المشاركة المباشرة؛ نُسخ النص بدلاً منها");
  };
  const exportSummary = (kind: "txt" | "pdf") => {
    if (!summaryText) {
      toast.error("ولّد ملخصاً أولاً قبل التصدير");
      return;
    }
    const content = buildSummaryExportText(summaryText, summaryLabel);
    const fileName = getExportFileName(kind, summaryLabel);
    if (kind === "txt") {
      downloadTextFile(content, fileName, "text/plain;charset=utf-8");
    } else {
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(12);
      const lines = doc.splitTextToSize(content, 520);
      doc.text(lines, 40, 52, { maxWidth: 520 });
      doc.save(fileName);
    }
    toast.success(`تم تصدير الملخص بصيغة ${kind.toUpperCase()}`);
  };

  if (!isAuthenticated || !user) {
    return (
      <LammaLayout>
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <MessageCircle className="mx-auto mb-4 h-12 w-12 text-[#FFD015]/60" />
          <p className="mb-6 text-lg font-black text-white">سجّل دخولك إلى لمة لعرض الرسائل الخاصة</p>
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

  const startThread = (id: number) => {
    setSelectedPeerId(id);
    setNewChatOpen(false);
  };

  return (
    <LammaLayout>
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pb-10 pt-6">
        {/* New chat dialog trigger row */}
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-black text-white">الرسائل الخاصة</h1>
          <button
            onClick={() => {
              setNewChatOpen(true);
              setQ("");
            }}
            className="flex items-center gap-2 rounded-xl bg-white/6 px-4 py-2.5 text-sm font-black text-white transition hover:bg-white/12 hover:text-[#FFD015] active:scale-[0.97]"
          >
            <UserPlus className="h-4 w-4" />
            محادثة جديدة
          </button>
        </div>

        {(peerUser || currentGroup) ? (
          /* ---- Chat view ---- */
          <div className="flex flex-col overflow-hidden rounded-3xl border backdrop-blur-xl transition-colors duration-200" style={{ ...chatSurfaceStyle, height: "min(70vh, 560px)" }}>
            <div className="flex items-center gap-3 border-b p-4 backdrop-blur-md" style={chatHeaderStyle}>
              <button
                onClick={() => {
                  setSelectedPeerId(null);
                  setSelectedGroupId(null);
                  void utils.lamma.messages.thread.invalidate();
                  void utils.lamma.messages.groupThread.invalidate();
                }}
                className="flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-white/6 text-white/80 transition hover:bg-white/12 active:scale-95"
                title="الرجوع"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              
              {peerUser ? (
                <button onClick={() => navigate(`/lamma/u/${peerUser.username}`)} className="flex flex-1 items-center gap-3">
                  <div className="relative">
                    <LammaAvatar user={peerUser} size={40} />
                    {presence?.isOnline && (
                      <span className="absolute bottom-0 left-0 h-3 w-3 rounded-full border-2 border-[#0b0e30] bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" />
                    )}
                  </div>
                  <span className="leading-tight text-right">
                    <span className="flex items-center gap-1.5 text-sm font-black text-white">
                      {peerUser.displayName}
                      <VerifiedBadge verified={peerUser.verified} size={14} />
                    </span>
                    <span className="flex items-center gap-1 text-xs text-white/50">
                      {presence?.isTyping ? (
                        <span className="flex items-center gap-1 text-[#FFD015] animate-pulse"><span className="h-1.5 w-1.5 rounded-full bg-[#FFD015]" /><Sparkles className="h-3 w-3" /> يكتب الآن...</span>
                      ) : presence?.isOnline ? (
                        <span className="flex items-center gap-1 text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> متصل الآن</span>
                      ) : (
                        "نشط مؤخراً"
                      )}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="flex flex-1 items-center gap-3">
                  <LammaAvatar user={{ avatarUrl: currentGroup?.imageUrl, displayName: currentGroup?.name }} size={40} />
                  <span className="text-sm font-black text-white">{currentGroup?.name}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSearchOpen(true)}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-white/6 text-white/60 transition hover:bg-white/12 hover:text-[#FFD015] active:scale-95"
                  title="البحث داخل المحادثة"
                  aria-label="البحث داخل المحادثة"
                >
                  <Search className="h-4 w-4" />
                </button>
                {groupId && (
                  <button onClick={() => setPollsOpen(true)} className="flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-[#FFD015]/10 text-[#FFD015] transition hover:bg-[#FFD015]/20 active:scale-95" title="استطلاعات المجموعة" aria-label="استطلاعات المجموعة">
                    <ListFilter className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => setGalleryOpen(true)}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-white/6 text-white/60 transition hover:bg-white/12 active:scale-95"
                  title="معرض الوسائط"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                {groupId && (
                  <button
                    onClick={() => setSettingsOpen(true)}
                    className="flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-white/6 text-white/60 transition hover:bg-white/12 active:scale-95"
                    title="إعدادات المجموعة"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                )}
                <button onClick={() => setThemePanelOpen(open => !open)} className="flex min-h-9 min-w-9 items-center justify-center rounded-xl transition hover:bg-white/12 active:scale-95" style={accentButtonStyle} title="تخصيص مظهر الدردشة" aria-label="تخصيص مظهر الدردشة">
                  <Palette className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setSummaryOpen(true)}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-[#FFD015]/10 text-[#FFD015] transition hover:bg-[#FFD015]/20 active:scale-95"
                  title="ملخص الذكاء الاصطناعي"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              </div>
            </div>
            {themePanelOpen && (
              <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3 text-xs text-white/75" style={{ backgroundColor: chatMode === "dark" ? "rgba(7,9,28,.72)" : "rgba(38,31,56,.86)" }}>
                <button type="button" onClick={() => setChatMode(mode => mode === "dark" ? "soft" : "dark")} className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 font-black transition hover:border-white/25" aria-label="تبديل الوضع الليلي">
                  {chatMode === "dark" ? <Moon className="h-3.5 w-3.5" style={{ color: chatAccent }} /> : <Sun className="h-3.5 w-3.5" style={{ color: chatAccent }} />}
                  {chatMode === "dark" ? "الوضع الليلي مفعّل" : "الوضع الهادئ"}
                </button>
                <span className="font-black">لون الدردشة</span>
                <div className="flex items-center gap-2" role="group" aria-label="ألوان الدردشة">
                  {accentChoices.map(color => <button key={color} type="button" onClick={() => setChatAccent(color)} className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${chatAccent === color ? "border-white scale-110" : "border-white/20"}`} style={{ backgroundColor: color }} aria-label={`اختيار اللون ${color}`} />)}
                </div>
                <label className="flex items-center gap-2 font-black">
                  <span>لغة تحويل الصوت</span>
                  <select value={voiceLanguage} onChange={event => setVoiceLanguage(normalizeVoiceLanguage(event.target.value))} className="rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-1 text-[10px] text-white outline-none" aria-label="لغة تحويل الصوت إلى نص">
                    <option value="ar">العربية</option><option value="en">English</option><option value="fr">Français</option><option value="tr">Türkçe</option>
                  </select>
                </label>
              </div>
            )}
            {groupId && (
              <div className="border-b border-[#FFD015]/15 bg-[#FFD015]/5 px-3 py-2">
                <div className="mb-2 flex items-center gap-2 text-[10px] font-black text-[#FFD015]"><Pin className="h-3 w-3" /> تصفية المثبتات</div>
                <div className="flex flex-wrap gap-2">
                  <select value={pinSortBy} onChange={e => setPinSortBy(e.target.value as "date" | "creator")} className="rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-1 text-[10px] text-white/75 outline-none"><option value="date">حسب التاريخ</option><option value="creator">حسب المنشئ</option></select>
                  <select value={pinSortOrder} onChange={e => setPinSortOrder(e.target.value as "asc" | "desc")} className="rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-1 text-[10px] text-white/75 outline-none"><option value="desc">الأحدث أولاً</option><option value="asc">الأقدم أولاً</option></select>
                  <select value={pinTargetType ?? "all"} onChange={e => setPinTargetType(e.target.value === "all" ? undefined : e.target.value as "message" | "poll")} className="rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-1 text-[10px] text-white/75 outline-none"><option value="all">الكل</option><option value="message">رسائل</option><option value="poll">استطلاعات</option></select>
                  <select value={pinCreatorId ?? "all"} onChange={e => setPinCreatorId(e.target.value === "all" ? undefined : Number(e.target.value))} className="max-w-[170px] rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-1 text-[10px] text-white/75 outline-none"><option value="all">كل المنشئين</option>{(groupMembers ?? []).map((member: any) => <option key={member.userId} value={member.userId}>{member.user?.displayName ?? member.user?.username ?? `عضو ${member.userId}`}</option>)}</select>
                </div>
              </div>
            )}
            {groupId && (pinnedData?.items ?? []).length > 0 && (
              <div className="border-b border-[#FFD015]/15 bg-[#FFD015]/5 px-3 py-2 custom-scrollbar">
                <div className="mb-1 flex items-center gap-2 text-[10px] font-black text-[#FFD015]"><Pin className="h-3 w-3" /> المثبتات {Number(pinnedData?.unreadCount ?? 0) > 0 && <span className="rounded-full bg-[#ef4444] px-1.5 py-0.5 text-[9px] text-white">{Number(pinnedData.unreadCount) > 99 ? "99+" : pinnedData.unreadCount} غير مقروء</span>}</div>
                <div className="flex gap-2 overflow-x-auto">
                  {(pinnedData.items as any[]).map(pin => {
                    const target = pin.targetType === "message" ? currentMessages?.find((message: any) => message.id === pin.targetId) : currentMessages?.find((message: any) => message.poll?.id === pin.targetId);
                    const openPin = () => { if (groupId) markPinReadMut.mutate({ groupId, pinId: pin.id }); if (target)                         navigateToMessage(target.id); };
                    return <button key={pin.id} type="button" onClick={openPin} className={`relative flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-right text-xs text-white/80 transition hover:border-[#FFD015]/60 ${pin.unread ? "border-[#FFD015]/60 bg-[#FFD015]/12 shadow-[0_0_18px_rgba(255,208,21,0.16)]" : "border-[#FFD015]/20 bg-white/5"}`}><Pin className="h-3.5 w-3.5 text-[#FFD015]" /><span className="max-w-[180px] truncate">{target?.text || (pin.targetType === "poll" ? "استطلاع مثبت" : "رسالة مثبتة")}</span>{pin.unread && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#ef4444] ring-2 ring-[#0b0e30]" aria-label="مثبت غير مقروء" />}</button>;
                  })}
                </div>
              </div>
            )}

            <div ref={scrollerRef} className="flex-1 space-y-4 overflow-y-auto p-4 custom-scrollbar">
              {currentMessages?.length === 0 && (
                <div className="flex h-full flex-col items-center justify-center space-y-4 opacity-40">
                  <div className="rounded-full bg-white/5 p-6 backdrop-blur-xl">
                    <MessageCircle className="h-12 w-12 text-[#FFD015]" />
                  </div>
                  <p className="text-sm font-medium text-white">ابدأ المحادثة برسالة ترحيب</p>
                </div>
              )}
              {currentMessages?.map((m: any, idx: number) => {
                const mine = m.senderId === user.id;
                const isLast = idx === currentMessages.length - 1;
                return (
                  <div 
                    id={getTargetMessageDomId(m.id)}
                    key={m.id} 
                    className={`flex group ${mine ? "justify-start" : "justify-end"} animate-in fade-in slide-in-from-bottom-2 duration-300 ${highlightedMessageId === m.id ? "message-target-flash" : ""}`}
                    style={{ animationDelay: `${idx * 20}ms` }}
                  >
                    <div
                      className={`relative max-w-[85%] transform transition-all duration-300 hover:scale-[1.01] ${
                        mine
                          ? "rounded-3xl rounded-br-lg text-white shadow-[0_10px_30px_-10px_rgba(34,37,144,0.4)]"
                          : "rounded-3xl rounded-bl-lg border border-white/10 bg-white/5 text-white/95 backdrop-blur-md shadow-[0_10px_30px_-10px_rgba(0,0,0,0.3)]"
                      } px-5 py-3.5`}
                      style={mine ? { background: `linear-gradient(135deg, ${chatAccent}, #14165c)` } : undefined}
                    >
                      {groupId && !mine && (
                        <div className="mb-1 text-[10px] font-black text-[#FFD015]/70">
                          {(m as any).senderName}
                        </div>
                      )}

                      {/* 3D Glass shine effect for incoming messages */}
                      {!mine && (
                        <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-white/5 to-transparent pointer-events-none" />
                      )}
                      
                      {/* Golden shine for new messages */}
                      {isLast && !(m as any).readAt && !mine && (
                        <div className="absolute -inset-[1px] rounded-3xl bg-gradient-to-r from-transparent via-[#FFD015]/30 to-transparent animate-shimmer pointer-events-none" />
                      )}

                      {(m as any).replyToMessageId && (() => {
                        const quoted = currentMessages.find((candidate: any) => candidate.id === (m as any).replyToMessageId);
                        return quoted ? (
                          <button type="button" onClick={() => navigateToMessage(quoted.id)} className="relative z-10 mb-3 w-full rounded-xl border-r-2 border-[#FFD015] bg-black/20 px-3 py-2 text-right transition hover:bg-black/30">
                            <span className="block text-[10px] font-black text-[#FFD015]">رد على {quoted.senderId === user.id ? "رسالتك" : quoted.senderName ?? "عضو المجموعة"}</span>
                            <span className="mt-1 block truncate text-xs text-white/60">{quoted.text || (quoted.mediaType === "audio" ? "رسالة صوتية" : "وسائط مرفقة")}</span>
                          </button>
                        ) : null;
                      })()}

                      {m.mediaType === "image" && m.mediaUrl && (
                        <div className="mb-2 overflow-hidden rounded-xl border border-white/10">
                          <img src={m.mediaUrl} alt="media" className="max-h-60 w-full object-cover" />
                        </div>
                      )}

                      {m.mediaType === "audio" && m.mediaUrl && (
                        <div className="relative z-10 mb-2 w-full max-w-[280px]">
                          <WaveformPlayer url={m.mediaUrl} mine={mine} />
                          {(() => {
                            const meta = (m as any).mediaMeta && typeof (m as any).mediaMeta === "object" && !Array.isArray((m as any).mediaMeta) ? (m as any).mediaMeta : null;
                            const transcript = voiceTranscripts[m.id] || (typeof meta?.transcript === "string" ? meta.transcript : "");
                            return transcript ? <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs leading-relaxed text-white/75"><div className="mb-1 flex items-center justify-between gap-2"><span className="text-[10px] font-black text-[#FFD015]/75">النص المحول تلقائياً</span><div className="flex items-center gap-1"><button type="button" onClick={() => void copyText(transcript, "تم نسخ النص الصوتي")} className="rounded-md p-1 text-white/45 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="نسخ النص المحول"><Copy className="h-3 w-3" /></button><button type="button" onClick={() => void shareText(transcript, "نص رسالة صوتية من Lamma")} className="rounded-md p-1 text-white/45 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="مشاركة النص المحول"><Share2 className="h-3 w-3" /></button></div></div><p className="whitespace-pre-wrap">{transcript}</p></div> : null;
                          })()}
                          <button type="button" onClick={() => { setVoiceSummaryTarget(m); setVoiceSummaryOpen(true); }} className="mt-2 flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black text-[#FFD015]/80 transition hover:bg-[#FFD015]/10 hover:text-[#FFD015]" aria-label="تلخيص الرسالة الصوتية">
                            <FileText className="h-3 w-3" /> تلخيص صوتي
                          </button>
                        </div>
                      )}

                      {(m as any).poll && (
                        <div className="relative z-10 mb-2 min-w-[240px] rounded-2xl border border-[#FFD015]/25 bg-[#07091c]/35 p-3">
                          <div className="mb-3 flex items-start gap-2">
                            <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD015]" />
                            <p className="text-sm font-black leading-relaxed text-white">{(m as any).poll.question}</p>
                          </div>
                          <div className="space-y-2">
                            {(m as any).poll.options.map((option: string, optionIndex: number) => {
                              const poll = (m as any).poll;
                              const count = poll.counts[optionIndex] ?? 0;
                              const percent = poll.totalVotes ? Math.round((count / poll.totalVotes) * 100) : 0;
                              const selected = poll.myVote === optionIndex;
                              return (
                                <button
                                  key={`${m.id}-poll-${optionIndex}`}
                                  type="button"
                                  disabled={poll.isClosed || votePollMut.isPending}
                                  onClick={() => votePollMut.mutate({ pollId: poll.id, optionIndex })}
                                  className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-right text-xs transition ${selected ? "border-[#FFD015] bg-[#FFD015]/15 text-[#FFD015]" : "border-white/10 bg-white/5 text-white/80 hover:border-[#FFD015]/50 hover:bg-white/10"} disabled:cursor-not-allowed disabled:opacity-75`}
                                >
                                  <span className="absolute inset-y-0 right-0 bg-[#FFD015]/10 transition-all" style={{ width: `${percent}%` }} />
                                  <span className="relative flex items-center justify-between gap-3">
                                    <span className="truncate">{option}</span>
                                    <span className="shrink-0 font-black">{percent}% · {count}</span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[10px] text-white/40">
                            <span>{(m as any).poll.totalVotes} تصويت</span>
                            <span>{(m as any).poll.isClosed ? "مغلق" : "اختر إجابتك"}</span>
                          </div>
                        </div>
                      )}

                      {m.text && <p className="relative z-10 whitespace-pre-wrap text-[15px] leading-relaxed tracking-tight">{m.text}</p>}
                      {translations[m.id] && <div className="relative z-10 mt-2 rounded-xl border border-[#FFD015]/20 bg-[#FFD015]/8 px-3 py-2 text-sm leading-relaxed text-[#FFF2a6]"><span className="mb-1 block text-[10px] font-black text-[#FFD015]/70">الترجمة إلى {translationLanguage}</span>{translations[m.id]}</div>}
                      {smartReplies?.messageId === m.id && (smartReplies?.items ?? []).length > 0 && <div className="relative z-10 mt-2 flex flex-wrap gap-1.5">{(smartReplies?.items ?? []).map(reply => <button key={reply} type="button" onClick={() => { setDraft(reply); setReplyTarget(m); }} className="rounded-full border border-[#FFD015]/30 bg-[#FFD015]/10 px-3 py-1.5 text-[11px] font-black text-[#FFF2a6] transition hover:bg-[#FFD015]/20 active:scale-95">{reply}</button>)}</div>}

                      <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
                        {((m as any).reactions ?? []).map((reaction: any) => (
                          <button key={`${m.id}-${reaction.emoji}`} type="button" onClick={() => addReactionMut.mutate({ messageId: m.id, emoji: reaction.emoji })} className={`rounded-full border px-2 py-1 text-xs transition-transform duration-200 hover:scale-110 active:scale-90 ${reaction.reacted ? "border-[#FFD015]/70 bg-[#FFD015]/15 text-[#FFD015] animate-bounce" : "border-white/10 bg-white/5 text-white/70 hover:border-[#FFD015]/50"}`}>
                            <span className="inline-block">{reaction.emoji}</span> {reaction.count}
                          </button>
                        ))}
                        {reactionChoices.map(emoji => (
                          <button key={`${m.id}-add-${emoji}`} type="button" onClick={() => addReactionMut.mutate({ messageId: m.id, emoji })} className="group/emoji rounded-full border border-white/5 bg-white/5 px-2 py-1 text-xs text-white/45 opacity-0 transition duration-200 hover:scale-125 hover:-rotate-6 hover:border-[#FFD015]/50 hover:text-[#FFD015] group-hover:opacity-100 focus:opacity-100 active:scale-90" aria-label={`إضافة تفاعل ${emoji}`}>
                            <span className="inline-block transition-transform duration-200 group-hover/emoji:scale-125">{emoji}</span>
                          </button>
                        ))}
                      </div>
                      
                      <div className="mt-2 flex items-center justify-between gap-4 relative z-10">
                        <button type="button" onClick={() => setReplyTarget(m)} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black text-white/40 transition hover:bg-white/10 hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]/60" aria-label="الرد على الرسالة">
                          <Reply className="h-3 w-3" /> رد
                        </button>
                        {m.text && <><select aria-label="لغة الترجمة" value={translationLanguage} onChange={event => setTranslationLanguage(event.target.value)} className="max-w-[82px] rounded-lg border border-white/10 bg-[#0b0e30] px-1.5 py-1 text-[10px] text-white/70 outline-none"><option>العربية</option><option>English</option><option>Français</option><option>Türkçe</option></select><button type="button" disabled={translateMut.isPending} onClick={() => translateMut.mutate({ messageId: m.id, targetLanguage: translationLanguage })} className="rounded-lg px-2 py-1 text-[10px] font-black text-white/40 transition hover:bg-[#FFD015]/10 hover:text-[#FFD015]">ترجمة</button><button type="button" disabled={suggestRepliesMut.isPending} onClick={() => suggestRepliesMut.mutate({ messageId: m.id })} className="rounded-lg px-2 py-1 text-[10px] font-black text-white/40 transition hover:bg-[#FFD015]/10 hover:text-[#FFD015]">ردود ذكية</button></>}
                        {mine && m.text && (
                          <button type="button" onClick={() => { setEditTarget(m); setEditDraft(m.text); }} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black text-white/40 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="تعديل الرسالة">
                            <Pencil className="h-3 w-3" /> تعديل
                          </button>
                        )}
                        {mine && (
                          <button type="button" onClick={() => hideMessageMut.mutate({ messageId: m.id })} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black text-white/40 transition hover:bg-red-400/20 hover:text-red-300" aria-label="إخفاء الرسالة">
                            <MoreHorizontal className="h-3 w-3" /> إخفاء
                          </button>
                        )}
                        {groupId && (
                          <button type="button" onClick={() => {
                            const pollTarget = (m as any).poll;
                            togglePinMut.mutate({ groupId, targetType: pollTarget ? "poll" : "message", targetId: pollTarget ? pollTarget.id : m.id });
                          }} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black text-white/40 transition hover:bg-[#FFD015]/15 hover:text-[#FFD015]" aria-label="تثبيت المحتوى">
                            <Pin className="h-3 w-3" /> تثبيت
                          </button>
                        )}
                        <span className={`text-[10px] font-medium tracking-wide uppercase ${mine ? "text-white/50" : "text-white/30"}`}>
                          {formatTimeAgo(m.createdAt)}
                        </span>
                        {mine && !groupId && getReceiptLabel(m, user.id) && (
                          <div className="flex items-center gap-1">
                            {getReceiptLabel(m, user.id) === "مقروءة" ? (
                              <span className="text-[10px] font-black text-[#FFD015] flex items-center gap-0.5">
                                <CheckCircle2 className="h-3 w-3" />
                                مقروءة
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-white/30 flex items-center gap-0.5">
                                <Clock className="h-3 w-3" />
                                مرسلة
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-white/10 p-3">
              {recording ? (
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-red-500/10 p-2 px-4 border border-red-500/20">
                  <div className="flex items-center gap-3">
                    <div className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-sm font-black text-red-500 tabular-nums">
                      {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={cancelRecording} className="p-2 text-white/40 hover:text-white transition">
                      <Trash2 className="h-5 w-5" />
                    </button>
                    <button 
                      onClick={stopRecording}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/20"
                    >
                      <Square className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : audioBlob ? (
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#FFD015]/10 p-2 px-4 border border-[#FFD015]/20">
                  <div className="flex items-center gap-3">
                    <Music className="h-4 w-4 text-[#FFD015]" />
                    <span className="text-sm font-black text-[#FFD015]">رسالة صوتية جاهزة</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setAudioBlob(null)} className="p-2 text-white/40 hover:text-white transition">
                      <Trash2 className="h-5 w-5" />
                    </button>
                    <button 
                      onClick={sendVoiceMessage}
                      disabled={sending}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFD015] text-[#07091c] shadow-lg shadow-[#FFD015]/20"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                {replyTarget && (
                  <div className="mb-2 flex items-center justify-between rounded-xl border-r-2 border-[#FFD015] bg-[#FFD015]/8 px-3 py-2 text-right">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-black text-[#FFD015]">الرد على {replyTarget.senderId === user.id ? "رسالتك" : replyTarget.senderName ?? "الرسالة المحددة"}</span>
                      <span className="mt-1 block truncate text-xs text-white/55">{replyTarget.text || (replyTarget.mediaType === "audio" ? "رسالة صوتية" : "وسائط مرفقة")}</span>
                    </div>
                    <button type="button" onClick={() => setReplyTarget(null)} className="rounded-lg p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white" aria-label="إلغاء الرد"><X className="h-4 w-4" /></button>
                  </div>
                )}
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    if (!draft.trim() || sending) return;
                    if (peerId === null && groupId === null) return;
                    setSending(true);
                    if (draftKey && typeof window !== "undefined") localStorage.removeItem(draftKey);
                    sendMut.mutate({ 
                      receiverId: peerId ?? undefined, 
                      groupId: groupId ?? undefined,
                      replyToMessageId: replyTarget?.id ?? undefined,
                      text: draft.trim().slice(0, 2000) 
                    });
                  }}
                  className="flex items-center gap-2"
                >
                  {groupId && (
                    <button
                      type="button"
                      onClick={() => setPollOpen(true)}
                      className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-[#FFD015]/10 text-[#FFD015] transition hover:bg-[#FFD015]/20 active:scale-[0.95]"
                      title="إنشاء استطلاع"
                    >
                      <BarChart3 className="h-5 w-5" />
                    </button>
                  )}
                  <input
                    id="lamma-composer"
                    value={draft}
                    onChange={e => {
                      setDraft(e.target.value);
                      handleTyping();
                    }}
                    onKeyDown={event => {
                      if (event.key === "Escape") { setReplyTarget(null); return; }
                      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
                    }}
                    placeholder="اكتب رسالة..."
                    maxLength={2000}
                    className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-5 py-3.5 text-sm text-white placeholder-white/35 outline-none transition-all duration-300 focus:border-[#FFD015]/60 focus:bg-white/10 focus:ring-4 focus:ring-[#FFD015]/10"
                  />
                  {draft.trim() ? (
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFD015] to-[#d9a800] text-[#07091c] shadow-lg shadow-[#FFD015]/20 transition hover:brightness-110 active:scale-[0.95] disabled:opacity-40"
                    >
                      <Send className="h-5 w-5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-white/6 text-white/60 transition hover:bg-white/12 hover:text-[#FFD015] active:scale-[0.95]"
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  )}
                </form>
                </>
              )}
            </div>
          </div>
        ) : (
          /* ---- Conversations list ---- */
          <div className="space-y-2">
            {convosPending && (
              <p className="py-10 text-center text-sm text-white/50">جاري تحميل المحادثات...</p>
            )}
            {!convosPending && (convos?.conversations ?? []).length === 0 && (
              <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
                <MessageCircle className="mx-auto mb-3 h-10 w-10 text-white/30" />
                <p className="text-sm text-white/55">لا توجد محادثات بعد</p>
                <p className="mt-1 text-xs text-white/35">ابدأ محادثة جديدة مع أي عضو في لمة</p>
              </div>
            )}
            {(convos?.conversations ?? []).map((c: any) => (
              <button
                key={c.type === 'dm' ? `dm-${c.peerId}` : `group-${c.groupId}`}
                onClick={() => {
                  if (c.type === 'dm') {
                    setSelectedPeerId(c.peerId);
                    setSelectedGroupId(null);
                  } else {
                    setSelectedGroupId(c.groupId);
                    setSelectedPeerId(null);
                  }
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.04] p-3.5 text-right transition hover:border-[#FFD015]/30 hover:bg-white/[0.08] active:scale-[0.99]"
              >
                <div className="relative shrink-0">
                  <LammaAvatar 
                    user={c.type === 'dm' ? c : { avatarUrl: c.imageUrl, displayName: c.name }} 
                    size={48} 
                  />
                  {c.unreadCount > 0 && (
                    <span className="absolute -top-1 -left-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#FFD015] px-1 text-[10px] font-black text-[#07091c]">
                      {c.unreadCount > 99 ? "99+" : c.unreadCount}
                    </span>
                  )}
                </div>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="flex items-center gap-1.5">
                      {lastChatKey === (c.type === 'dm' ? `dm:${c.peerId}` : `group:${c.groupId}`) && <Pin className="h-3 w-3 text-[#FFD015]" />}
                      <span className="text-sm font-black text-white">{c.type === 'dm' ? c.displayName : c.name}</span>
                    {c.type === 'dm' && <VerifiedBadge verified={c.verified ?? null} size={13} />}
                  </span>
                  <span className="block truncate text-xs text-white/45">
                    {c.type === 'dm' ? `@${c.username}` : 'مجموعة'}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block truncate text-xs text-white/60">{c.lastText ?? ""}</span>
                  <span className="block text-[10px] text-white/35">{c.lastAt ? formatTimeAgo(new Date(c.lastAt)) : ""}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Poll Composer Dialog */}
      <Dialog open={pollOpen} onOpenChange={setPollOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-right font-black text-white">
              <BarChart3 className="h-5 w-5 text-[#FFD015]" />
              استطلاع جديد
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-3">
            <input value={pollQuestion} onChange={event => setPollQuestion(event.target.value)} maxLength={500} placeholder="ما السؤال الذي تريد طرحه؟" className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60" />
            {pollOptions.map((option, index) => (
              <div key={`poll-option-${index}`} className="flex items-center gap-2">
                <input value={option} onChange={event => setPollOptions(current => current.map((value, currentIndex) => currentIndex === index ? event.target.value : value))} maxLength={160} placeholder={`الخيار ${index + 1}`} className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60" />
                {pollOptions.length > 2 && <button type="button" onClick={() => setPollOptions(current => current.filter((_, currentIndex) => currentIndex !== index))} className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-red-300" aria-label="حذف الخيار"><X className="h-4 w-4" /></button>}
              </div>
            ))}
            {pollOptions.length < 8 && <button type="button" onClick={() => setPollOptions(current => [...current, ""])} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#FFD015]/30 py-2 text-xs font-black text-[#FFD015] hover:bg-[#FFD015]/10"><Plus className="h-4 w-4" /> إضافة خيار</button>}
            <button type="button" disabled={createPollMut.isPending || !pollQuestion.trim() || pollOptions.filter(option => option.trim()).length < 2} onClick={() => createPollMut.mutate({ groupId: groupId!, question: pollQuestion.trim(), options: pollOptions.map(option => option.trim()).filter(Boolean) })} className="w-full rounded-xl bg-gradient-to-br from-[#FFD015] to-[#d9a800] py-3 text-sm font-black text-[#07091c] shadow-lg shadow-[#FFD015]/20 disabled:opacity-40">{createPollMut.isPending ? "جاري النشر..." : "نشر الاستطلاع"}</button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Group Polls Tab Dialog */}
      <Dialog open={pollsOpen} onOpenChange={setPollsOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-lg" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-right font-black text-white"><ListFilter className="h-5 w-5 text-[#FFD015]" /> استطلاعات المجموعة</DialogTitle>
          </DialogHeader>
          <div className="flex gap-2 rounded-2xl bg-white/5 p-1">
            {(["active", "past"] as const).map(tab => (
              <button key={tab} type="button" onClick={() => setPollTab(tab)} className={`flex-1 rounded-xl px-3 py-2 text-xs font-black transition ${pollTab === tab ? "bg-[#FFD015] text-[#07091c]" : "text-white/55 hover:bg-white/10 hover:text-white"}`}>
                {tab === "active" ? "نشطة" : "سابقة"}
              </button>
            ))}
          </div>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto py-3">
            {groupPollsPending ? <p className="py-10 text-center text-sm text-white/45">جاري تحميل الاستطلاعات...</p> : (() => {
              const visiblePolls = (groupPolls as any[]).filter(poll => pollTab === "active" ? poll.status !== "closed" && !poll.closedAt : poll.status === "closed" || Boolean(poll.closedAt));
              return visiblePolls.length ? visiblePolls.map((poll: any) => {
                const options = poll.options ?? poll.pollOptions ?? [];
                return <div key={poll.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-[#FFD015]/30">
                  <div className="mb-3 flex items-start justify-between gap-3"><p className="text-sm font-black leading-relaxed text-white">{poll.question}</p><span className="shrink-0 rounded-full bg-[#FFD015]/10 px-2 py-1 text-[10px] font-black text-[#FFD015]">{pollTab === "active" ? "نشط" : "منتهٍ"}</span></div>
                  <div className="space-y-2">{options.map((option: any, index: number) => <div key={`${poll.id}-${index}`} className="rounded-xl bg-white/5 px-3 py-2 text-xs text-white/70"><div className="flex justify-between gap-2"><span>{option.label ?? option.text ?? option}</span><span className="text-[#FFD015]">{option.votes ?? option.voteCount ?? 0}</span></div></div>)}</div>
                </div>;
              }) : <div className="py-12 text-center"><BarChart3 className="mx-auto mb-3 h-9 w-9 text-white/20" /><p className="text-sm text-white/45">لا توجد استطلاعات {pollTab === "active" ? "نشطة" : "سابقة"}</p></div>;
            })()}
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Summary Dialog */}
      <Dialog open={summaryOpen} onOpenChange={setSummaryOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader>
            <DialogTitle className="text-right font-black text-white flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#FFD015]" />
              ملخص المحادثة بالذكاء الاصطناعي
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {summaryData?.summary ? (
              <div className="rounded-2xl bg-white/5 p-4 text-sm leading-relaxed text-white/90 border border-white/10">
                {summaryData.summary.summary}
                <div className="mt-4 text-[10px] text-white/30 text-left">
                  آخر تحديث: {formatTimeAgo(new Date(summaryData.summary.createdAt))}
                </div>
              </div>
            ) : (
              <div className="text-center py-6 text-white/40 text-sm">
                لا يوجد ملخص متاح لهذه المحادثة حالياً
              </div>
            )}
            
            {summaryText && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button type="button" onClick={() => void copyText(summaryText, "تم نسخ الملخص")} className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-black text-white/75 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="نسخ ملخص المحادثة"><Copy className="h-3.5 w-3.5" /> نسخ</button>
              <button type="button" onClick={() => void shareText(summaryText, `ملخص محادثة ${summaryLabel}`)} className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-black text-white/75 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="مشاركة ملخص المحادثة"><Share2 className="h-3.5 w-3.5" /> مشاركة</button>
              <button type="button" onClick={() => exportSummary("txt")} className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-black text-white/75 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="تصدير الملخص كنص"><Download className="h-3.5 w-3.5" /> TXT</button>
              <button type="button" onClick={() => exportSummary("pdf")} className="flex items-center justify-center gap-1 rounded-xl border border-[#FFD015]/25 bg-[#FFD015]/10 px-2 py-2 text-[11px] font-black text-[#FFD015] transition hover:bg-[#FFD015]/20" aria-label="تصدير الملخص كملف PDF"><FileDown className="h-3.5 w-3.5" /> PDF</button>
            </div>}
            <button
              onClick={() => summarizeMut.mutate({ peerId: peerId ?? undefined, groupId: groupId ?? undefined })}
              disabled={summarizeMut.isPending}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FFD015] to-[#d9a800] py-3 text-sm font-black text-[#07091c] shadow-lg shadow-[#FFD015]/20 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              {summarizeMut.isPending ? "جاري التلخيص..." : "توليد ملخص جديد"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Voice message AI summary dialog */}
      <Dialog open={voiceSummaryOpen} onOpenChange={setVoiceSummaryOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-lg" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-right font-black text-white"><FileText className="h-5 w-5 text-[#FFD015]" /> تلخيص الرسالة الصوتية</DialogTitle></DialogHeader>
          <div className="space-y-4 py-3">
            <p className="text-sm text-white/60">يحوّل النظام الصوت إلى نص ثم ينشئ ملخصاً مختصراً. تبقى الرسالة الصوتية الأصلية محفوظة.</p>
            {voiceSummaryMut.data?.transcript && <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm leading-relaxed text-white/75"><div className="mb-1 text-[10px] font-black text-white/40">النص المستخرج</div>{voiceSummaryMut.data.transcript}</div>}
            {voiceSummaryMut.data?.summary && <div className="rounded-2xl border border-[#FFD015]/25 bg-[#FFD015]/8 p-4 text-sm leading-relaxed text-white/90"><div className="mb-1 text-[10px] font-black text-[#FFD015]">الملخص</div>{voiceSummaryMut.data.summary}</div>}
            <button type="button" disabled={!voiceSummaryTarget || voiceSummaryMut.isPending} onClick={() => voiceSummaryTarget && voiceSummaryMut.mutate({ messageId: voiceSummaryTarget.id, language: voiceLanguage })} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#FFD015] to-[#d9a800] py-3 text-sm font-black text-[#07091c] shadow-lg shadow-[#FFD015]/20 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"><Sparkles className="h-4 w-4" />{voiceSummaryMut.isPending ? "جاري تفريغ الصوت وتلخيصه..." : voiceSummaryMut.data ? "إعادة استخدام الملخص" : "إنشاء ملخص صوتي"}</button>
          </div>
        </DialogContent>
      </Dialog>

      {/* In-chat search dialog */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-lg" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-right font-black text-white"><Search className="h-5 w-5 text-[#FFD015]" /> البحث داخل المحادثة</DialogTitle></DialogHeader>
          <input autoFocus value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="اكتب كلمة أو عبارة للبحث..." className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20" />
          {searchItems.length > 0 && <div className="mt-2 flex items-center justify-between rounded-xl border border-[#FFD015]/15 bg-[#FFD015]/5 px-3 py-2 text-xs text-white/65"><span>نتيجة {searchIndex + 1} من {searchItems.length}</span><div className="flex gap-1"><button type="button" disabled={searchIndex === 0} onClick={() => { const next = getBoundedSearchIndex(searchIndex, searchItems.length, -1); setSearchIndex(next); navigateToMessage(searchItems[next].id); }} className="rounded-lg p-1.5 text-[#FFD015] transition hover:bg-[#FFD015]/15 disabled:opacity-30" aria-label="النتيجة السابقة"><ChevronRight className="h-4 w-4" /></button><button type="button" disabled={searchIndex >= searchItems.length - 1} onClick={() => { const next = getBoundedSearchIndex(searchIndex, searchItems.length, 1); setSearchIndex(next); navigateToMessage(searchItems[next].id); }} className="rounded-lg p-1.5 text-[#FFD015] transition hover:bg-[#FFD015]/15 disabled:opacity-30" aria-label="النتيجة التالية"><ChevronLeft className="h-4 w-4" /></button></div></div>}
          <div className="max-h-[55vh] space-y-2 overflow-y-auto py-2">
            {messageSearchPending && <p className="py-8 text-center text-sm text-white/45">جاري البحث...</p>}
            {!searchQuery.trim() && <p className="py-8 text-center text-sm text-white/45">ابحث في الرسائل والردود ضمن هذه المحادثة فقط</p>}
            {searchQuery.trim() && !messageSearchPending && searchItems.length === 0 && <p className="py-8 text-center text-sm text-white/45">لا توجد نتائج مطابقة</p>}
            {searchItems.map((result: any, index: number) => <div key={result.id} className={`w-full rounded-2xl border p-3 text-right transition ${index === searchIndex ? "border-[#FFD015]/70 bg-[#FFD015]/10" : "border-white/10 bg-white/5 hover:border-[#FFD015]/40 hover:bg-white/10"}`}><button type="button" onClick={() => { setSearchIndex(index); setSearchOpen(false); navigateToMessage(result.id); }} className="w-full text-right"><div className="mb-1 flex items-center justify-between gap-3 text-[10px] text-white/40"><span>{result.senderId === user.id ? "أنت" : "عضو المحادثة"}</span><span>{formatTimeAgo(result.createdAt)}</span></div><p className="whitespace-pre-wrap text-sm leading-relaxed text-white/90"><HighlightedText text={result.text ?? (result.mediaType === "audio" ? "رسالة صوتية" : "وسائط مرفقة")} query={searchQuery} /></p>{result.replyToMessageId && <span className="mt-1 block text-[10px] text-[#FFD015]/70">يتضمن رداً مقتبساً</span>}</button><button type="button" onClick={() => { setReplyTarget(result); setSearchOpen(false); navigateToMessage(result.id); }} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#FFD015]/25 bg-[#FFD015]/10 px-2.5 py-1.5 text-[10px] font-black text-[#FFD015] transition hover:bg-[#FFD015]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]/60" aria-label="الرد السريع على الرسالة"><Reply className="h-3.5 w-3.5" /> رد سريع</button></div>)}
          </div>
        </DialogContent>
      </Dialog>

      {/* Non-destructive message edit dialog */}
      <Dialog open={Boolean(editTarget)} onOpenChange={open => { if (!open) { setEditTarget(null); setEditDraft(""); } }}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-right font-black text-white"><Pencil className="h-5 w-5 text-[#FFD015]" /> تعديل الرسالة</DialogTitle></DialogHeader>
          <textarea autoFocus value={editDraft} onChange={e => setEditDraft(e.target.value)} rows={4} className="w-full resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm leading-relaxed text-white outline-none focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20" />
          <button type="button" disabled={!editDraft.trim() || editMessageMut.isPending} onClick={() => editTarget && editMessageMut.mutate({ messageId: editTarget.id, text: editDraft.trim() })} className="w-full rounded-xl bg-gradient-to-br from-[#FFD015] to-[#d9a800] py-3 text-sm font-black text-[#07091c] shadow-lg shadow-[#FFD015]/20 disabled:opacity-40">{editMessageMut.isPending ? "جاري الحفظ..." : "حفظ التعديل"}</button>
          <p className="text-center text-[10px] text-white/35">سيبقى سجل الرسالة السابق محفوظاً للشفافية.</p>
        </DialogContent>
      </Dialog>

      {/* New chat dialog */}
      <Dialog open={newChatOpen} onOpenChange={setNewChatOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader>
            <DialogTitle className="text-right font-black text-white">محادثة جديدة</DialogTitle>
          </DialogHeader>
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="ابحث عن اسم المستخدم..."
            className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20"
          />
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {!q.trim() && <p className="py-4 text-center text-sm text-white/50">ابحث عن عضو لبدء محادثة</p>}
            {q.trim() && searchPending && <p className="py-4 text-center text-sm text-white/50">جاري البحث...</p>}
            {q.trim() && !searchPending && (searchResults?.users ?? []).length === 0 && (
              <p className="py-4 text-center text-sm text-white/50">لا توجد نتائج لـ &ldquo;{q}&rdquo;</p>
            )}
            {(searchResults?.users ?? []).map(u => (
              <button
                key={u.id}
                onClick={() => startThread(u.id)}
                className="flex w-full items-center gap-3 rounded-xl p-2.5 text-right transition hover:bg-white/6"
              >
                <LammaAvatar user={u} size={40} />
                <span className="leading-tight">
                  <span className="flex items-center gap-1.5 text-sm font-black text-white">
                    {u.displayName}
                    <VerifiedBadge verified={u.verified} size={13} />
                  </span>
                  <span className="block text-xs text-white/50">@{u.username}</span>
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Group Settings Dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader>
            <DialogTitle className="text-right font-black text-white flex items-center gap-2">
              <Settings className="h-5 w-5 text-[#FFD015]" />
              إعدادات المجموعة
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="flex flex-col items-center gap-3">
              <LammaAvatar user={{ avatarUrl: currentGroup?.imageUrl, displayName: currentGroup?.name }} size={80} />
              <div className="text-center">
                <h3 className="font-black text-white">{currentGroup?.name}</h3>
                <p className="text-xs text-white/40">{groupMembers?.length} أعضاء</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-black text-white/40 uppercase tracking-wider">
                <span>الأعضاء</span>
                <Users className="h-3 w-3" />
              </div>
              <div className="max-h-60 space-y-2 overflow-y-auto custom-scrollbar">
                {groupMembers?.map((m: any) => (
                  <div key={m.userId} className="flex items-center justify-between rounded-xl bg-white/5 p-2 border border-white/5">
                    <div className="flex items-center gap-2">
                      <LammaAvatar user={m.user} size={32} />
                      <div className="leading-tight">
                        <div className="flex items-center gap-1 text-xs font-black text-white">
                          {m.user.displayName}
                          <VerifiedBadge verified={m.user.verified} size={12} />
                        </div>
                        <div className="text-[10px] text-white/40">
                          {m.role === 'admin' ? 'مسؤول' : 'عضو'}
                        </div>
                      </div>
                    </div>
                    {currentGroup?.createdBy === user.id && m.userId !== user.id && (
                      <div className="flex items-center gap-1">
                        {m.role !== 'admin' && (
                          <button
                            onClick={() => promoteAdminMut.mutate({ groupId: groupId!, userId: m.userId })}
                            className="p-1.5 text-green-400 hover:bg-white/5 rounded-lg transition"
                            title="ترقية لمسؤول"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => removeMemberMut.mutate({ groupId: groupId!, userId: m.userId })}
                          className="p-1.5 text-red-400 hover:bg-white/5 rounded-lg transition"
                          title="إزالة"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Shared Media Gallery Dialog */}
      <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
        <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-2xl" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
          <DialogHeader>
            <DialogTitle className="text-right font-black text-white flex items-center gap-2">
              <LayoutGrid className="h-5 w-5 text-[#FFD015]" />
              معرض الوسائط
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3 py-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
            {currentMessages?.filter(m => m.mediaUrl).length === 0 ? (
              <div className="col-span-3 py-20 text-center text-white/40 text-sm">
                لا توجد وسائط في هذه المحادثة
              </div>
            ) : (
              currentMessages?.filter((m: any) => m.mediaUrl).map((m: any) => (
                <div key={m.id} className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                  {m.mediaType === "image" ? (
                    <img src={m.mediaUrl!} alt="gallery" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#FFD015]/60">
                      <Music className="h-8 w-8" />
                      <span className="text-[10px] font-black uppercase">رسالة صوتية</span>
                    </div>
                  )}
                  <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/60 to-transparent p-2 opacity-0 transition group-hover:opacity-100">
                    <span className="text-[9px] font-bold text-white/80">{formatTimeAgo(m.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </LammaLayout>
  );
}
