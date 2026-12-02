import { useState, useEffect, useRef, useCallback, type PointerEvent as ReactPointerEvent } from "react";
import type { Area } from "react-easy-crop";
import { useParams, useLocation } from "wouter";
import { toast } from "sonner";
import { BadgeCheck, CalendarDays, Edit3, Image as ImageIcon, Loader2, Lock, MessageSquare, Trash2, UserX, Youtube, Twitter, Facebook, Instagram, Github, Globe, Share2, Plus, AtSign, MapPin, BriefcaseBusiness, BarChart3, Heart, FolderOpen, Bell, Video, Archive, RotateCcw, Eye, Send, Smile, Play, X, ChevronLeft, ChevronRight, Volume2, VolumeX, Pause, Maximize2 } from "lucide-react";
import { lammaTrpc, useLammaAuth } from "@/lib/lamma/trpc";
import { LammaLayout } from "@/components/lamma/LammaNav";
import { StoryManagementPanel } from "@/components/lamma/StoryManagementPanel";
import { PostCard } from "@/components/lamma/PostCard";
import { FollowButton, type PostItem } from "@/components/lamma/PostCard";
import { BlockUserButton } from "@/components/lamma/BlockUserButton";
import { FollowListDialog } from "@/components/lamma/FollowListDialog";
import { LammaAvatar, VerifiedBadge, VERIFIED_COLORS, formatTimeAgo, useUploadMedia, CreatePostDialog, RenderTextWithMentions } from "@/components/lamma/LammaShared";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import Cropper from "react-easy-crop";
/**
 * Verification goal progress bar: shows distance to the next tier
 * (bronze → silver @ 1,000 → blue @ 10,000). Gold is reserved for the official account.
 */
function VerificationProgress({ verified, followers }: { verified: string | null; followers: number }) {
  const goldOnly = verified === "gold";
  if (goldOnly) {
    return (
      <section className="rounded-2xl border border-[#FFD015]/25 bg-gradient-to-br from-[#FFD015]/10 to-[#222590]/15 p-4 text-right">
        <p className="flex items-center gap-1.5 font-black text-[#FFD015]">
          <BadgeCheck className="h-4 w-4" />
          حساب موثّق ذهبي — العلامة الحصرية للحساب الرسمي @cplus_tv
        </p>
      </section>
    );
  }
  const tier = verified === "silver" ? "silver" : verified === "blue" ? "blue" : "bronze";
  const stages: { name: string; at: number; color: string; nextText: string }[] = [
    { name: "برونزية", at: 0, color: "#cd7f32", nextText: "العلامة الفضية" },
    { name: "فضية", at: 1_000, color: "#c0c7d8", nextText: "العلامة الزرقاء" },
    { name: "زرقاء", at: 10_000, color: "#3b82f6", nextText: "أقصى مستوى" },
  ];
  const currentIdx = stages.findIndex(s => s.name === (tier === "bronze" ? "برونزية" : tier === "silver" ? "فضية" : "زرقاء"));
  const current = stages[currentIdx];
  const next = stages[currentIdx + 1];
  const reachedAt = current.at;
  const goal = next ? next.at : reachedAt;
  const remaining = next ? goal - followers : 0;
  const pct = Math.min(100, Math.max(2, Math.round((followers / goal) * 100)));
  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-4 text-right">
      <div className="flex items-center justify-between">
        <p className="text-sm font-black text-white">رحلة التوثيق</p>
        <span className="text-xs text-white/50">{current.name} • {followers.toLocaleString("ar-IQ")} متابع</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${current.color}, #FFD015)` }}
        />
      </div>
      {next ? (
        <p className="mt-2 text-xs text-white/60">
          أنت على بعد <span className="font-black text-[#FFD015]">{remaining.toLocaleString("ar-IQ")} متابعًا</span> من الحصول على {next.nextText}
        </p>
      ) : (
        <p className="mt-2 text-xs text-[#FFD015] font-black">أقصى مستوى! 🎉</p>
      )}
    </section>
  );
}

type Tab = "posts" | "media" | "likes" | "stories" | "projects" | "settings" | "archive" | "mentions";

type SocialLinks = Record<string, string>;
type StoryVisualStyle = {
  scale: number;
  offsetX: number;
  offsetY: number;
  background: "midnight" | "aurora" | "sunset" | "paper" | "neon";
  filter: "none" | "cinema" | "mono" | "warm" | "cool" | "vivid";
  fontFamily: "sans" | "serif" | "mono" | "display";
  fontSize: number;
  textAlign: "left" | "center" | "right";
};
const DEFAULT_STORY_STYLE: StoryVisualStyle = { scale: 1, offsetX: 0, offsetY: 0, background: "midnight", filter: "none", fontFamily: "sans", fontSize: 16, textAlign: "right" };
const STORY_STYLE_PRESETS: Array<{ id: string; name: string; style: Pick<StoryVisualStyle, "background" | "filter" | "fontFamily" | "fontSize" | "textAlign"> }> = [
  { id: "breaking", name: "خبر عاجل", style: { background: "midnight", filter: "cinema", fontFamily: "display", fontSize: 20, textAlign: "right" } },
  { id: "aurora", name: "وهج الشفق", style: { background: "aurora", filter: "vivid", fontFamily: "sans", fontSize: 18, textAlign: "center" } },
  { id: "sunset", name: "غروب دافئ", style: { background: "sunset", filter: "warm", fontFamily: "serif", fontSize: 19, textAlign: "center" } },
  { id: "mono", name: "أبيض وأسود", style: { background: "paper", filter: "mono", fontFamily: "mono", fontSize: 16, textAlign: "left" } },
];
const STORY_FONT_FAMILIES: Record<StoryVisualStyle["fontFamily"], string> = { sans: "ui-sans-serif, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, monospace", display: "Impact, ui-sans-serif, sans-serif" };
type StoryStyleTemplate = { name: string; background: StoryVisualStyle["background"]; filter: StoryVisualStyle["filter"]; fontFamily: StoryVisualStyle["fontFamily"]; fontSize: number; textAlign: StoryVisualStyle["textAlign"] };
const STORY_BACKGROUNDS: Record<StoryVisualStyle["background"], string> = {
  midnight: "linear-gradient(135deg,#090b24,#222590)", aurora: "linear-gradient(135deg,#0b3b4a,#633c8f,#0b0e30)",
  sunset: "linear-gradient(135deg,#7f1d45,#f97316,#facc15)", paper: "linear-gradient(135deg,#f8fafc,#cbd5e1)", neon: "linear-gradient(135deg,#111827,#7c3aed,#06b6d4)",
};
const STORY_FILTERS: Record<StoryVisualStyle["filter"], string> = {
  none: "none", cinema: "contrast(1.12) saturate(.86) brightness(.9)", mono: "grayscale(1) contrast(1.08)", warm: "sepia(.28) saturate(1.25)", cool: "saturate(.9) hue-rotate(18deg)", vivid: "saturate(1.45) contrast(1.08)",
};


function parseJsonRecord(value: string | null | undefined): Record<string, string> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, string> : {};
  } catch { return {}; }
}

function SocialIcon({ name }: { name: string }) {
  const key = name.toLowerCase();
  if (key.includes("youtube")) return <Youtube className="h-4 w-4 text-[#FF0000]" />;
  if (key.includes("instagram")) return <Instagram className="h-4 w-4 text-[#E4405F]" />;
  if (key.includes("twitter") || key === "x") return <Twitter className="h-4 w-4 text-[#1DA1F2]" />;
  if (key.includes("facebook")) return <Facebook className="h-4 w-4 text-[#1877F2]" />;
  if (key.includes("tiktok")) return <span className="text-sm font-black text-white">♪</span>;
  return <Globe className="h-4 w-4 text-[#FFD015]" />;
}

function BlockedUsersSection() {
  const utils = lammaTrpc.useUtils();
  const { data: blockedData, isLoading } = lammaTrpc.lamma.blocks.list.useQuery(undefined);
  const blocked = blockedData?.blockedUsers ?? [];

  const unblockMutation = lammaTrpc.lamma.blocks.unblock.useMutation({
    onSuccess: () => {
      toast.success("أُلغي الحظر");
      utils.lamma.blocks.list.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  return (
    <section className="space-y-3">
      <p className="text-sm font-black text-[#FFD015]">المحظورون</p>
      {isLoading ? (
        <div className="h-16 animate-pulse rounded-xl bg-white/5" />
      ) : blocked.length === 0 ? (
        <p className="rounded-xl bg-white/5 p-4 text-sm text-white/50">لم تحظر أي مستخدم بعد</p>
      ) : (
        <ul className="space-y-2">
          {blocked.map(b => (
            <li key={b.id} className="flex items-center justify-between rounded-xl bg-white/5 p-3">
              <span className="text-sm font-black text-white">@{b.username} {b.displayName !== b.username ? `• ${b.displayName}` : ""}</span>
              <button
                onClick={() => unblockMutation.mutate({ userId: b.id })}
                disabled={unblockMutation.isPending}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-black text-white/80 transition hover:border-red-400/40 hover:text-red-300 active:scale-[0.97] disabled:opacity-50"
              >
                رفع الحظر
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LammaProfile() {
  const params = useParams<{ username: string }>();
  const { user: me, isAuthenticated } = useLammaAuth();
  const [, navigate] = useLocation();
  const initialTab: Tab =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("story")
      ? "stories"
      : typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "settings"
        ? "settings"
        : "posts";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [externalLink, setExternalLink] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [profession, setProfession] = useState("");
  const [city, setCity] = useState("");
  const [interests, setInterests] = useState("");
  const [socialLinksText, setSocialLinksText] = useState("");
  const [coverMotionEnabled, setCoverMotionEnabled] = useState(true);
  const [followNotifyDefault, setFollowNotifyDefault] = useState(true);
  const [lastSeenPrivacy, setLastSeenPrivacy] = useState<"everyone" | "followers" | "none">("everyone");
  const [mentionPrivacy, setMentionPrivacy] = useState<"everyone" | "followers" | "none">("everyone");
  const [composerOpen, setComposerOpen] = useState(false);

  const username = decodeURIComponent(params.username ?? "");

  const { data: searchResult } = lammaTrpc.lamma.users.search.useQuery(
    { q: username },
    { enabled: username.length > 0 },
  );
  const targetUser = (searchResult?.users ?? []).find(
    u => u.username.toLowerCase() === username.toLowerCase(),
  );

  const { data: profileData, isLoading, error } = lammaTrpc.lamma.users.profile.useQuery(
    { userId: targetUser?.id ?? 0 },
    { enabled: !!targetUser?.id },
  );
  const profile = profileData?.user ?? null;
  const profileNotFound = !isLoading && username.length > 0 && !targetUser;
  const isOwner = isAuthenticated && !!me && !!profile && me.id === profile.id;

  const { data: postsData, isLoading: postsLoading } = lammaTrpc.lamma.posts.list.useQuery(
    { userId: profile?.id ?? null, limit: 20, includePinned: true },
    { enabled: !!profile?.id && ["posts", "media", "archive"].includes(tab) },
  );
  const { data: profileStats } = lammaTrpc.lamma.users.stats.useQuery(
    { userId: profile?.id ?? 0 },
    { enabled: !!profile?.id },
  );
  const { data: storiesData, isLoading: storiesLoading } = lammaTrpc.lamma.stories.list.useQuery(
    { userId: profile?.id ?? 0, includeExpired: isOwner },
    { enabled: !!profile?.id && tab === "stories" },
  );
  const { data: projectsData, isLoading: projectsLoading } = lammaTrpc.lamma.projects.list.useQuery(
    { userId: profile?.id ?? 0, includeArchived: isOwner },
    { enabled: !!profile?.id && tab === "projects" },
  );
  const { data: likedPostsData, isLoading: likedPostsLoading } = lammaTrpc.lamma.users.likedPosts.useQuery(
    { userId: profile?.id ?? 0, limit: 20 },
    { enabled: !!profile?.id && tab === "likes" },
  );

  const { data: mentionsData, isLoading: mentionsLoading } = lammaTrpc.lamma.notifications.mentions.useQuery(
    { limit: 20 },
    { enabled: !!profile?.id && isOwner && tab === "mentions" },
  );
  const { data: storyAnalytics, isLoading: storyAnalyticsLoading } = lammaTrpc.lamma.stories.analytics.useQuery(
    { userId: profile?.id ?? 0 },
    { enabled: !!profile?.id && isOwner && tab === "stories" },
  );
  const { data: storyStyleTemplatesData } = lammaTrpc.lamma.stories.styleTemplates.get.useQuery(undefined, { enabled: isOwner });
  const personalStoryTemplates = (storyStyleTemplatesData?.templates ?? []) as StoryStyleTemplate[];
  useEffect(() => {
    if (!profile) return;
    const title = `${profile.displayName || profile.username} (@${profile.username}) | لمة - CPlus TV`;
    const description = (profile.bio || `اكتشف ملف ${profile.displayName || profile.username} ومنشوراته ومشاريعه على لمة.`).slice(0, 160);
    document.title = title;
    const upsert = (selector: string, attrs: Record<string, string>, content: string) => {
      let node = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!node) { node = document.createElement("meta"); Object.entries(attrs).forEach(([key, value]) => node!.setAttribute(key, value)); document.head.appendChild(node); }
      node.setAttribute("content", content);
    };
    upsert('meta[name="description"]', { name: "description" }, description);
    upsert('meta[property="og:title"]', { property: "og:title" }, title);
    upsert('meta[property="og:description"]', { property: "og:description" }, description);
    upsert('meta[property="og:type"]', { property: "og:type" }, "profile");
    upsert('meta[property="og:url"]', { property: "og:url" }, window.location.href);
    if (profile.avatarUrl) upsert('meta[property="og:image"]', { property: "og:image" }, profile.avatarUrl);
    upsert('meta[name="twitter:card"]', { name: "twitter:card" }, profile.avatarUrl ? "summary_large_image" : "summary");
    upsert('meta[name="twitter:title"]', { name: "twitter:title" }, title);
    upsert('meta[name="twitter:description"]', { name: "twitter:description" }, description);
    return () => { document.title = "CPlus TV - قناة سي بلس الفضائية"; };
  }, [profile]);
  const [listOpen, setListOpen] = useState<"followers" | "following" | null>(null);
  const { data: statsData } = lammaTrpc.lamma.follows.stats.useQuery(
    { userIds: profile ? [profile.id] : [] },
    { enabled: !!profile?.id },
  );
  const { data: myFollowing } = lammaTrpc.lamma.follows.myFollowing.useQuery(undefined, { enabled: isAuthenticated });
  const followers = statsData?.stats?.[profile?.id ?? -1]?.followers ?? 0;
  const following = statsData?.stats?.[profile?.id ?? -1]?.following ?? 0;

  // Settings state
  const [newPwd, setNewPwd] = useState("");
  const [curPwd, setCurPwd] = useState("");
  const [adOpen, setAdOpen] = useState(false);
  const [adProject, setAdProject] = useState("");
  const [adBody, setAdBody] = useState("");
  const [adDuration, setAdDuration] = useState<"3days" | "week" | "month">("week");
  const [adPreview, setAdPreview] = useState<string | null>(null);
  const [adFile, setAdFile] = useState<File | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreviewUrl, setStoryPreviewUrl] = useState<string | null>(null);
  const [editingStoryId, setEditingStoryId] = useState<number | null>(null);
  const [storyCaption, setStoryCaption] = useState("");
  const [storyStatus, setStoryStatus] = useState<"draft" | "scheduled" | "published">("published");
  const [storyScheduledAt, setStoryScheduledAt] = useState("");
  const [storyInteractiveType, setStoryInteractiveType] = useState<"none" | "sticker" | "poll" | "question">("none");
  const [storySticker, setStorySticker] = useState("✨");
  const [storyPollQuestion, setStoryPollQuestion] = useState("");
  const [storyPollOptions, setStoryPollOptions] = useState(["نعم", "لا"]);
  const [storyQuestionPrompt, setStoryQuestionPrompt] = useState("");
  const [storyVisualStyle, setStoryVisualStyle] = useState<StoryVisualStyle>(DEFAULT_STORY_STYLE);
  const [storyTemplateName, setStoryTemplateName] = useState("");
  const [storyPreviewFullscreen, setStoryPreviewFullscreen] = useState(false);
  const [storyResponse, setStoryResponse] = useState("");
  const [activeStoryId, setActiveStoryId] = useState<number | null>(null);
  const [storyReplyText, setStoryReplyText] = useState("");
  const [storyProgress, setStoryProgress] = useState(0);
  const [storyMuted, setStoryMuted] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.sessionStorage.getItem("lamma-story-muted") !== "false";
  });
  const [storyPaused, setStoryPaused] = useState(false);
  const [storyHoldFeedback, setStoryHoldFeedback] = useState(false);
  const [storyMediaLoading, setStoryMediaLoading] = useState(false);
  const [storyMediaError, setStoryMediaError] = useState(false);
  const storyVideoRef = useRef<HTMLVideoElement>(null);
  const storyHoldTimerRef = useRef<number | null>(null);
  const storyHeldRef = useRef(false);
  const storyPausedRef = useRef(false);
  const storyPointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const storySwipeRef = useRef(false);
  const viewedStoryRequestRef = useRef<number | null>(null);
  const activeStory = (storiesData?.items ?? []).find(story => story.id === activeStoryId) ?? null;
  const activeStoryIndex = activeStory ? (storiesData?.items ?? []).findIndex(story => story.id === activeStory.id) : -1;
  useEffect(() => {
    if (!storyFile) {
      setStoryPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(storyFile);
    setStoryPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [storyFile]);
  const editingStory = (storiesData?.items ?? []).find(story => story.id === editingStoryId) ?? null;
  const storyPreviewMediaType = storyFile
    ? (storyFile.type.startsWith("video/") ? "video" : "image")
    : editingStory?.mediaType ?? null;
  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [projectImage, setProjectImage] = useState<File | null>(null);

  const updateMutation = lammaTrpc.lamma.users.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("حُفظت الإعدادات");
      setEditing(false);
      utils.lamma.users.profile.invalidate({ userId: targetUser?.id ?? 0 });
      utils.lamma.auth.me.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const utils = lammaTrpc.useUtils();
  const { uploadMedia, isPending: uploading } = useUploadMedia();

  const adRequestMutation = lammaTrpc.lamma.adRequests.create.useMutation({
    onSuccess: () => {
      toast.success("أُرسل طلب الإعلان إلى الحساب الرسمي، سيجري مراجعته من الإدارة");
      setAdOpen(false);
      setAdProject("");
      setAdBody("");
      setAdPreview(null);
      setAdFile(null);
    },
    onError: err => toast.error(err.message),
  });

  const myAdStatus = lammaTrpc.lamma.adRequests.myList.useQuery(undefined, { enabled: isAuthenticated });

  const adCancelMutation = lammaTrpc.lamma.adRequests.cancel.useMutation({
    onSuccess: () => {
      toast.success("أُلغي الطلب");
      myAdStatus.refetch();
    },
    onError: err => toast.error(err.message),
  });

  const avatarMutation = lammaTrpc.lamma.users.updateAvatar.useMutation({
    onSuccess: () => {
      toast.success("حُدّثت الصورة الشخصية");
      utils.lamma.users.profile.invalidate({ userId: targetUser?.id ?? 0 });
      utils.lamma.auth.me.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const coverMutation = lammaTrpc.lamma.users.updateCoverImage.useMutation({
    onSuccess: () => {
      toast.success("حُدّث غلاف الملف الشخصي");
      utils.lamma.users.profile.invalidate({ userId: targetUser?.id ?? 0 });
      utils.lamma.auth.me.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const storyViewMutation = lammaTrpc.lamma.stories.recordView.useMutation({
    onSuccess: () => {
      utils.lamma.stories.analytics.invalidate({ userId: profile?.id ?? 0 });
    },
  });
  useEffect(() => {
    if (!storiesData?.items?.length || typeof window === "undefined") return;
    const requestedId = Number(new URLSearchParams(window.location.search).get("story"));
    if (!Number.isInteger(requestedId) || requestedId <= 0) return;
    const requested = storiesData.items.find(story => story.id === requestedId);
    if (!requested) return;
    setActiveStoryId(current => current === requested.id ? current : requested.id);
    if (!isOwner && isAuthenticated && viewedStoryRequestRef.current !== requested.id) {
      viewedStoryRequestRef.current = requested.id;
      storyViewMutation.mutate({ storyId: requested.id });
    }
  }, [storiesData, isOwner, isAuthenticated]);
  useEffect(() => {
    if (!isOwner || typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("compose") !== "1") return;
    setTab("stories");
    setComposerOpen(true);
  }, [isOwner]);
  const moveStory = useCallback((direction: -1 | 1) => {
    const items = storiesData?.items ?? [];
    if (activeStoryIndex < 0) return;
    const nextIndex = activeStoryIndex + direction;
    if (nextIndex >= 0 && nextIndex < items.length) setActiveStoryId(items[nextIndex].id);
    else if (direction === 1) setActiveStoryId(null);
  }, [activeStoryIndex, storiesData]);
  const advanceStory = useCallback(() => moveStory(1), [moveStory]);
  useEffect(() => {
    if (typeof window !== "undefined") window.sessionStorage.setItem("lamma-story-muted", String(storyMuted));
  }, [storyMuted]);
  const pauseStory = useCallback(() => {
    storyPausedRef.current = true;
    setStoryPaused(true);
    setStoryHoldFeedback(true);
    if (activeStory?.mediaType === "video") storyVideoRef.current?.pause();
  }, [activeStory?.mediaType]);
  const resumeStory = useCallback(() => {
    storyPausedRef.current = false;
    setStoryPaused(false);
    setStoryHoldFeedback(false);
    if (activeStory?.mediaType === "video") void storyVideoRef.current?.play().catch(() => undefined);
  }, [activeStory?.mediaType]);
  const handleStoryPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    storyPointerStartRef.current = { x: event.clientX, y: event.clientY };
    storySwipeRef.current = false;
    if (event.pointerType !== "mouse") event.currentTarget.setPointerCapture?.(event.pointerId);
    if (storyHoldTimerRef.current !== null) window.clearTimeout(storyHoldTimerRef.current);
    storyHoldTimerRef.current = window.setTimeout(() => {
      storyHeldRef.current = true;
      pauseStory();
    }, 260);
  }, [pauseStory]);
  const handleStoryPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const start = storyPointerStartRef.current;
    if (!start) return;
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (distance < 12) return;
    storySwipeRef.current = true;
    if (storyHoldTimerRef.current !== null) window.clearTimeout(storyHoldTimerRef.current);
    storyHoldTimerRef.current = null;
  }, []);
  const handleStoryPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (storyHoldTimerRef.current !== null) window.clearTimeout(storyHoldTimerRef.current);
    storyHoldTimerRef.current = null;
    const start = storyPointerStartRef.current;
    storyPointerStartRef.current = null;
    if (storyHeldRef.current) {
      storyHeldRef.current = false;
      resumeStory();
      return;
    }
    if (!start || !storySwipeRef.current) return;
    storySwipeRef.current = false;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) > 55 && Math.abs(deltaX) > Math.abs(deltaY)) moveStory(deltaX < 0 ? 1 : -1);
  }, [moveStory, resumeStory]);
  useEffect(() => {
    if (!activeStory) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveStoryId(null);
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveStory(1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        moveStory(-1);
      } else if (event.key === " " && event.target === document.body) {
        event.preventDefault();
        if (storyPausedRef.current) resumeStory();
        else pauseStory();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeStory?.id, moveStory, pauseStory, resumeStory]);
  useEffect(() => () => {
    if (storyHoldTimerRef.current !== null) window.clearTimeout(storyHoldTimerRef.current);
  }, []);
  useEffect(() => {
    storyHeldRef.current = false;
    storyPausedRef.current = false;
    storyPointerStartRef.current = null;
    storySwipeRef.current = false;
    setStoryPaused(false);
    setStoryHoldFeedback(false);
    setStoryProgress(0);
    setStoryMediaError(false);
    setStoryMediaLoading(!!activeStory);
  }, [activeStory?.id]);
  useEffect(() => {
    if (!activeStory || activeStory.mediaType === "video") {
      if (!activeStory) setStoryProgress(0);
      return;
    }
    setStoryProgress(0);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (storyPausedRef.current) return;
      const nextProgress = Math.min(100, ((Date.now() - startedAt) / 5000) * 100);
      setStoryProgress(nextProgress);
      if (nextProgress >= 100) {
        window.clearInterval(timer);
        advanceStory();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [activeStory?.id, activeStory?.mediaType, advanceStory]);
  useEffect(() => {
    if (!activeStory || isOwner || !isAuthenticated || viewedStoryRequestRef.current === activeStory.id) return;
    viewedStoryRequestRef.current = activeStory.id;
    storyViewMutation.mutate({ storyId: activeStory.id });
  }, [activeStory?.id, isOwner, isAuthenticated]);
  const { data: storyInteractions } = lammaTrpc.lamma.stories.interactions.useQuery(
    { storyId: activeStoryId ?? 0 },
    { enabled: !!activeStoryId && isAuthenticated },
  );
  const storyReactMutation = lammaTrpc.lamma.stories.react.useMutation({
    onSuccess: () => {
      utils.lamma.stories.interactions.invalidate({ storyId: activeStoryId ?? 0 });
      utils.lamma.stories.analytics.invalidate({ userId: profile?.id ?? 0 });
    },
    onError: err => toast.error(err.message),
  });
  const storyResponseMutation = lammaTrpc.lamma.stories.respond.useMutation({
    onSuccess: () => { setStoryResponse(""); utils.lamma.stories.interactions.invalidate({ storyId: activeStoryId ?? 0 }); toast.success("تم تسجيل إجابتك"); },
    onError: err => toast.error(err.message),
  });
  const storyReplyMutation = lammaTrpc.lamma.stories.reply.useMutation({
    onSuccess: () => {
      setStoryReplyText("");
      utils.lamma.stories.interactions.invalidate({ storyId: activeStoryId ?? 0 });
      utils.lamma.stories.analytics.invalidate({ userId: profile?.id ?? 0 });
      toast.success("أُرسل الرد إلى صاحب القصة");
    },
    onError: err => toast.error(err.message),
  });
  const resetStoryComposer = () => {
    setStoryFile(null);
    setStoryPreviewUrl(null);
    setEditingStoryId(null);
    setStoryCaption("");
    setStoryScheduledAt("");
    setStoryStatus("published");
    setStoryInteractiveType("none");
    setStorySticker("✨");
    setStoryPollQuestion("");
    setStoryPollOptions(["نعم", "لا"]);
    setStoryQuestionPrompt("");
    setStoryVisualStyle(DEFAULT_STORY_STYLE);
    setStoryPreviewFullscreen(false);
  };
  const storyMutation = lammaTrpc.lamma.stories.create.useMutation({
    onSuccess: (_result) => { toast.success(storyStatus === "draft" ? "حُفظت المسودة" : storyStatus === "scheduled" ? "جُدولت القصة بنجاح" : "نُشرت القصة وستختفي بعد 24 ساعة"); resetStoryComposer(); utils.lamma.stories.list.invalidate({ userId: profile?.id ?? 0, includeExpired: isOwner }); },
    onError: err => toast.error(err.message),
  });
  const storyUpdateMutation = lammaTrpc.lamma.stories.update.useMutation({
    onSuccess: () => {
      toast.success("حُدّثت القصة دون حذف سجلها");
      resetStoryComposer();
      utils.lamma.stories.list.invalidate({ userId: profile?.id ?? 0, includeExpired: isOwner });
    },
    onError: err => toast.error(err.message),
  });
  const storyStyleTemplatesMutation = lammaTrpc.lamma.stories.styleTemplates.set.useMutation({
    onSuccess: () => { toast.success("تم حفظ قالب المظهر"); setStoryTemplateName(""); utils.lamma.stories.styleTemplates.get.invalidate(); },
    onError: err => toast.error(err.message),
  });
  const projectAddMutation = lammaTrpc.lamma.projects.add.useMutation({
    onSuccess: () => { toast.success("أُضيف المشروع إلى ملفك"); setProjectTitle(""); setProjectDescription(""); setProjectUrl(""); setProjectImage(null); utils.lamma.projects.list.invalidate({ userId: profile?.id ?? 0, includeArchived: isOwner }); },
    onError: err => toast.error(err.message),
  });
  const projectUpdateMutation = lammaTrpc.lamma.projects.update.useMutation({
    onSuccess: () => { toast.success("حُدّث المشروع"); utils.lamma.projects.list.invalidate({ userId: profile?.id ?? 0, includeArchived: isOwner }); },
    onError: err => toast.error(err.message),
  });

  const pwdMutation = lammaTrpc.lamma.users.changePassword.useMutation({
    onSuccess: () => {
      toast.success("تغيّرت كلمة المرور");
      setCurPwd("");
      setNewPwd("");
    },
    onError: err => toast.error(err.message),
  });

  // ---- Avatar cropper ----
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  // ref guarantees we always save the *latest* pixel crop at click time
  // (onCropComplete fires asynchronously during drag, and state can lag behind)
  const croppedAreaRef = useRef<Area | null>(null);

  // ---- Cover cropper (wide banner) ----
  const [coverSrc, setCoverSrc] = useState<string | null>(null);
  const [coverCrop, setCoverCrop] = useState({ x: 0, y: 0 });
  const [coverZoom, setCoverZoom] = useState(1);
  const [coverCroppedArea, setCoverCroppedArea] = useState<Area | null>(null);
  const coverCroppedAreaRef = useRef<Area | null>(null);

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    const imgSrc = await new Promise<string>(resolve => {
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
    setCropSrc(imgSrc);
    e.target.value = "";
    // Smart auto-crop: detect the face and center the square crop on it
    try {
      if (typeof window !== "undefined" && !(window as unknown as { faceapi?: unknown }).faceapi) {
        const faceapi = await import("face-api.js");
        (window as unknown as { faceapi: unknown }).faceapi = faceapi;
        const modelsUrl = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights";
        await faceapi.nets.tinyFaceDetector.loadFromUri(modelsUrl);
      }
      const faceapi = (window as unknown as { faceapi: unknown }).faceapi as typeof import("face-api.js");
      const img = await faceapi.fetchImage(imgSrc);
      const detections = await faceapi.detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 }));
      if (detections.length > 0) {
        const face = detections.sort((a, b) => b.score - a.score)[0].box;
        const imgW = img.width;
        const imgH = img.height;
        const cx = face.x + face.width / 2;
        const cy = face.y + face.height / 2;
        const side = Math.min(imgW, imgH);
        // Slight zoom-out so the face sits comfortably in the circle
        const targetSide = Math.min(side, Math.max(imgW, imgH) * 0.9);
        const zoom = side < Math.max(imgW, imgH) ? Math.max(imgW, imgH) / targetSide : 1;
        if (zoom > 1.05) {
          setZoom(Math.min(zoom, 3));
          setCrop({ x: Math.min(Math.max((imgW - side) / 2 - (cx - imgW / 2), -300), 300), y: Math.min(Math.max((imgH - side) / 2 - (cy - imgH / 2), -300), 300) });
        }
      }
    } catch {
      // Face detection failed (network/unsupported) — keep the default centered crop
    }
  };

  const handleCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    const imgSrc = await new Promise<string>(resolve => {
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
    setCoverSrc(imgSrc);
    e.target.value = "";
    // Smart auto-crop: detect the face and center the crop on it (for small photos)
    try {
      if (typeof window !== "undefined" && !(window as unknown as { faceapi?: unknown }).faceapi) {
        const faceapi = await import("face-api.js");
        (window as unknown as { faceapi: unknown }).faceapi = faceapi;
        const modelsUrl = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights";
        await faceapi.nets.tinyFaceDetector.loadFromUri(modelsUrl);
      }
      const faceapi = (window as unknown as { faceapi: unknown }).faceapi as typeof import("face-api.js");
      const img = await faceapi.fetchImage(imgSrc);
      const detections = await faceapi.detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 }));
      if (detections.length > 0) {
        // Center on the first (largest-score) face
        const face = detections.sort((a, b) => b.score - a.score)[0].box;
        const imgW = img.width;
        const imgH = img.height;
        const coverW = imgW; // aspect 3:1 → crop width
        const coverH = imgW / 3;
        const clampedH = Math.min(coverH, imgH);
        const clampedW = clampedH * 3;
        const cx = face.x + face.width / 2;
        const cy = face.y + face.height / 2;
        // Zoom only if the image is small relative to the cover aspect
        const zoom = clampedW < imgW ? imgW / clampedW : 1;
        if (zoom > 1.05) {
          setCoverZoom(Math.min(zoom, 3));
          setCoverCrop({ x: (imgW - clampedW) / 2 - (cx - imgW / 2), y: Math.min(Math.max((imgH - clampedH) / 2 - (cy - imgH / 2), -200), 200) });
        }
      }
    } catch {
      // Face detection failed (network/unsupported) — keep the default centered crop
    }
  };

  const onCropComplete = (_: Area, pixelCrop: Area) => {
    // react-easy-crop's second arg is the crop rectangle in the IMAGE'S NATURAL
    // pixel space — exactly the coordinates drawImage expects. Keep both the
    // ref (for saving) and the state (for debugging/logging).
    croppedAreaRef.current = pixelCrop;
    setCroppedArea(pixelCrop);
  };

  const onCoverCropComplete = (_: Area, pixelCrop: Area) => {
    coverCroppedAreaRef.current = pixelCrop;
    setCoverCroppedArea(pixelCrop);
  };

  const saveCropped = async () => {
    // prefer the ref (latest at click time) over possibly-stale state
    const area = croppedAreaRef.current ?? croppedArea;
    if (!cropSrc || !area) return;
    const url = await uploadCroppedAvatar(cropSrc, area);
    if (url) avatarMutation.mutate({ avatarUrl: url });
    setCropSrc(null);
    setZoom(1);
    setCrop({ x: 0, y: 0 });
  };

  const saveCover = async () => {
    const area = coverCroppedAreaRef.current ?? coverCroppedArea;
    if (!coverSrc || !area) return;
    const url = await uploadCroppedCover(coverSrc, area);
    if (url) coverMutation.mutate({ coverImage: url });
    setCoverSrc(null);
    setCoverZoom(1);
    setCoverCrop({ x: 0, y: 0 });
  };

  const getCroppedImg = (imageSrc: string, area: Area, width: number, height: number): Promise<Blob> =>
    new Promise((resolve, reject) => {
      const image = new Image();
      // data URLs must not use crossOrigin (only needed for http/https sources)
      if (imageSrc.startsWith("http")) image.crossOrigin = "anonymous";
      image.addEventListener("load", () => {
        try {
          // crop area from react-easy-crop onCropComplete is in the image's NATURAL
          // pixel space, so it maps directly to the drawImage source rectangle.
          const sx = Math.min(Math.max(area.x, 0), image.naturalWidth);
          const sy = Math.min(Math.max(area.y, 0), image.naturalHeight);
          const sw = Math.min(area.width, image.naturalWidth - sx);
          const sh = Math.min(area.height, image.naturalHeight - sy);
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d")!;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
          canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("فشل تحويل الصورة"))), "image/jpeg", 0.9);
        } catch (err) {
          reject(err);
        }
      });
      image.addEventListener("error", () => reject(new Error("فشل تحميل الصورة")));
      image.src = imageSrc;
    });

  const uploadCroppedAvatar = async (src: string, area: Area) => {
    try {
      const blob = await getCroppedImg(src, area, 480, 480);
      const file = new File([blob], "avatar.png", { type: "image/png" });
      const result = await uploadMedia(file);
      return result?.url ?? null;
    } catch {
      toast.error("تعذّر رفع الصورة — جرّب صورة أصغر");
      return null;
    }
  };

  const uploadCroppedCover = async (src: string, area: Area) => {
    try {
      const blob = await getCroppedImg(src, area, 1200, 400);
      const file = new File([blob], "cover.jpg", { type: "image/jpeg" });
      const result = await uploadMedia(file);
      return result?.url ?? null;
    } catch {
      toast.error("تعذّر رفع الغلاف — جرّب صورة أصغر");
      return null;
    }
  };

    const downloadQR = async () => {
    if (!qrRef.current) return;
    try {
      const html2canvas = (await import("html2canvas")).default;
      const canvas = await html2canvas(qrRef.current, {
        backgroundColor: "#0b0e30",
        scale: 2,
      });
      const link = document.createElement("a");
      link.download = `lamma-qr-${profile?.username}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      toast.success("تم تحميل رمز QR بنجاح");
    } catch (err) {
      toast.error("فشل تحميل رمز QR");
    }
  };

  const handleShare = async () => {
    if (!profile) return;
    const shareData = {
      title: `ملف ${profile.displayName} على لمة`,
      text: `شاهد ملف ${profile.displayName} (@${profile.username}) على لمة - مجتمع قناة سي بلس`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        toast.success("تم نسخ رابط الملف الشخصي!");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        await navigator.clipboard.writeText(window.location.href);
        toast.success("تم نسخ رابط الملف الشخصي!");
      }
    }
  };

  useEffect(() => {
    if (window.location.hash && !postsLoading && postsData?.items.length) {
      const id = window.location.hash.slice(1);
      const el = document.getElementById(id);
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 500);
      }
    }
  }, [window.location.hash, postsLoading, postsData]);

  if (error || profileNotFound) {
    return (
      <LammaLayout>
        <div className="mx-auto mt-16 max-w-md rounded-3xl border border-red-400/25 bg-red-500/10 p-8 text-center backdrop-blur-xl">
          <UserX className="mx-auto mb-3 h-10 w-10 text-red-300" />
          <p className="font-black text-white">الحساب غير موجود</p>
          <p className="mt-1 text-sm text-white/60">لا يوجد حساب بالاسم &ldquo;{username}&rdquo; في لمة</p>
          <button
            onClick={() => navigate("/lamma")}
            className="mt-5 rounded-full bg-white/10 px-6 py-2.5 text-sm font-black text-white transition hover:bg-white/15"
          >
            العودة إلى الرئيسية
          </button>
        </div>
      </LammaLayout>
    );
  }

  const socialLinks = parseJsonRecord((profile as any)?.socialLinks);
  const profilePrivacy = parseJsonRecord((profile as any)?.profilePrivacy);
  const activeInteractive = (() => { if (!activeStory?.interactiveData) return null; try { return JSON.parse(activeStory.interactiveData) as { type?: string; sticker?: string; question?: string; prompt?: string; options?: string[] }; } catch { return null; } })();

  const startEdit = () => {
    setDisplayName(profile?.displayName ?? "");
    setBio(profile?.bio ?? "");
    setExternalLink(profile?.externalLink ?? "");
    setWhatsapp(profile?.whatsapp ?? "");
    setProfession((profile as any)?.profession ?? "");
    setCity((profile as any)?.city ?? "");
    setInterests((profile as any)?.interests ?? "");
    setSocialLinksText(Object.entries(parseJsonRecord((profile as any)?.socialLinks)).map(([key, value]) => `${key}: ${value}`).join("\n"));
    setCoverMotionEnabled((profile as any)?.coverMotionEnabled ?? true);
    setFollowNotifyDefault((profile as any)?.followNotifyDefault ?? true);
    setLastSeenPrivacy((profile as any)?.lastSeenPrivacy ?? "everyone");
    setMentionPrivacy((profile as any)?.mentionPrivacy ?? "everyone");
    setEditing(true);
  };

  const beginStoryEdit = (story: NonNullable<typeof storiesData>["items"][number]) => {
    let interactive: { type?: string; sticker?: string; question?: string; prompt?: string; options?: string[]; style?: Partial<StoryVisualStyle> } = { type: "none" };
    try { if (story.interactiveData) interactive = JSON.parse(story.interactiveData); } catch { /* legacy or malformed data stays as no interaction */ }
    setEditingStoryId(story.id);
    setStoryFile(null);
    setStoryPreviewUrl(story.mediaUrl);
    setStoryCaption(story.caption ?? "");
    setStoryStatus(story.status === "scheduled" ? "scheduled" : story.status === "draft" ? "draft" : "published");
    setStoryScheduledAt(story.scheduledAt ? new Date(story.scheduledAt).toISOString().slice(0, 16) : "");
    setStoryInteractiveType(interactive.type === "sticker" || interactive.type === "poll" || interactive.type === "question" ? interactive.type : "none");
    setStorySticker(interactive.sticker ?? "✨");
    setStoryPollQuestion(interactive.question ?? "");
    setStoryPollOptions(interactive.options?.length ? interactive.options : ["نعم", "لا"]);
    setStoryQuestionPrompt(interactive.prompt ?? "");
    setStoryVisualStyle({ ...DEFAULT_STORY_STYLE, ...(interactive.style ?? {}) });
  };

  return (
    <LammaLayout>
      {isLoading && (
        <div className="mx-auto mt-10 max-w-3xl">
          <div className="h-56 animate-pulse rounded-3xl bg-white/5" />
        </div>
      )}

      {profile && (
        <>
          {/* Profile header */}
          <section className="mx-auto mt-6 max-w-3xl rounded-[2rem] border border-white/10 bg-[#0b0e30]/80 backdrop-blur-xl">
            <div className="relative overflow-hidden rounded-t-[2rem]">
            <div
              className="h-44"
              style={
                profile.coverImage
                  ? { backgroundImage: `url(${profile.coverImage})`, backgroundSize: "cover", backgroundPosition: "center" }
                  : { background: "linear-gradient(120deg,#222590 0%,#0b0e30 45%,rgba(255,208,21,0.35) 100%)" }
              }
            >
              {isOwner && (
                <div className="absolute left-3 top-3 z-10 flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[#0b0e30]/70 px-3 py-1.5 text-xs font-black text-white backdrop-blur transition hover:bg-[#0b0e30]/90 hover:text-[#FFD015]">
                    <ImageIcon className="h-3.5 w-3.5 text-[#FFD015]" />
                    تغيير الغلاف
                    <input type="file" accept="image/*" onChange={handleCover} className="hidden" />
                  </label>
                  {profile.coverImage && (
                    <button
                      onClick={() => coverMutation.mutate({ clearCover: true }, { onSuccess: () => toast.success("حُذف الغلاف وعاد التصميم الافتراضي") })}
                      disabled={coverMutation.isPending}
                      className="flex items-center gap-1.5 rounded-full bg-red-500/20 px-3 py-1.5 text-xs font-black text-red-200 backdrop-blur transition hover:bg-red-500/35 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف الغلاف
                    </button>
                  )}
                </div>
              )}
            </div>
            </div>
            <div className="relative z-10 -mt-16 px-6 pb-6">
              {isOwner && (
                <div className="mb-4 flex items-center justify-end gap-2">
                  <button
                    onClick={() => setTab("posts")}
                    className={`rounded-full px-4 py-1.5 text-xs font-black transition ${tab === "posts" ? "bg-[#FFD015] text-[#0b0e30]" : "bg-white/5 text-white/60 hover:bg-white/10"}`}
                  >
                    المنشورات
                  </button>
                  <button
                    onClick={() => setTab("archive")}
                    className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black transition ${tab === "archive" ? "bg-[#FFD015] text-[#0b0e30]" : "bg-white/5 text-white/60 hover:bg-white/10"}`}
                  >
                    <Lock className="h-3 w-3" />
                    الأرشيف
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-end gap-4">
                  <span className="relative rounded-full bg-[#0b0e30] ring-4 ring-[#0b0e30]">
                    {isOwner && !editing ? (
                      <label className="block cursor-pointer">
                        <LammaAvatar user={profile} size={92} />
                        <span className="absolute flex translate-x-14 translate-y-14 items-center justify-center rounded-full bg-[#222590] p-1.5 ring-2 ring-[#0b0e30]">
                          <ImageIcon className="h-3.5 w-3.5 text-[#FFD015]" />
                        </span>
                        <input type="file" accept="image/*" onChange={handleAvatar} className="hidden" />
                      </label>
                    ) : (
                      <LammaAvatar user={profile} size={92} />
                    )}
                  </span>
                  <div className="pb-2 text-right leading-tight">
                    <span className="flex items-center gap-2 text-2xl font-black text-white">
                      {profile.displayName}
                      <VerifiedBadge verified={profile.verified} size={20} />
                    </span>
                    <span className="block text-sm text-white/50">@{profile.username}</span>
                    <span className="mt-1 flex items-center gap-1 text-xs text-white/45">
                      <CalendarDays className="h-3 w-3" />
                      انضم {formatTimeAgo(profile.createdAt)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!editing && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setQrOpen(true)}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/10 hover:text-[#FFD015] active:scale-[0.97]"
                        title="رمز QR"
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
                      </button>
                      <button
                        onClick={handleShare}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:bg-white/10 hover:text-[#FFD015] active:scale-[0.97]"
                        title="مشاركة الملف"
                      >
                        <Share2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  {isOwner && !editing && (
                    <>
                      <button
                        onClick={() => setComposerOpen(true)}
                        className="flex items-center gap-1.5 rounded-full bg-[#FFD015] px-5 py-2 text-sm font-black text-[#0b0e30] shadow-lg shadow-[#FFD015]/20 transition hover:opacity-90 active:scale-[0.97]"
                      >
                        <Plus className="h-4 w-4" />
                        نشر
                      </button>

                      <button
                        onClick={startEdit}
                        className="flex items-center gap-2 rounded-full border border-[#FFD015]/40 px-5 py-2 text-sm font-black text-[#FFD015] transition hover:bg-white/5 active:scale-[0.97]"
                      >
                        <Edit3 className="h-4 w-4" />
                        تعديل الملف
                      </button>
                    </>
                  )}
                  {!isOwner && isAuthenticated && me && profile && (
                    <>
                      <button
                        onClick={() => navigate(`/lamma/messages?with=${encodeURIComponent(profile.username)}`)}
                        className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-black text-white transition hover:bg-white/10 hover:text-[#FFD015] active:scale-[0.97]"
                      >
                        <MessageSquare className="h-4 w-4" />
                        مراسلة
                      </button>
                      <FollowButton targetUserId={profile.id} followed={(myFollowing?.followingIds ?? []).includes(profile.id)} />
                      <BlockUserButton targetUserId={profile.id} displayName={profile.displayName} />
                    </>
                  )}
                </div>
              </div>

              {profile.bio && (
                <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-white/5 p-4 text-sm leading-relaxed text-white/90">
                    <RenderTextWithMentions 
                      text={profile.bio} 
                      onNavigate={(u: string) => navigate(`/lamma/u/${u}`)}
                      onHashtag={(h) => navigate(`/lamma/search?q=${encodeURIComponent(h)}&type=posts`)}
                    />
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-4 px-1">
                {profile.externalLink && (
                  <div className="flex items-center gap-2">
                    {(() => {
                      const url = profile.externalLink.toLowerCase();
                      if (url.includes("youtube.com") || url.includes("youtu.be")) return <Youtube className="h-4 w-4 text-[#FF0000]" />;
                      if (url.includes("twitter.com") || url.includes("x.com")) return <Twitter className="h-4 w-4 text-[#1DA1F2]" />;
                      if (url.includes("facebook.com")) return <Facebook className="h-4 w-4 text-[#1877F2]" />;
                      if (url.includes("instagram.com")) return <Instagram className="h-4 w-4 text-[#E4405F]" />;
                      if (url.includes("github.com")) return <Github className="h-4 w-4 text-white" />;
                      return <Globe className="h-4 w-4 text-[#FFD015]" />;
                    })()}
                    <a 
                      href={profile.externalLink.startsWith('http') ? profile.externalLink : `https://${profile.externalLink}`} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-sm font-black text-[#FFD015] hover:underline"
                    >
                      {profile.externalLink.replace(/^https?:\/\//, '').split('/')[0]}
                    </a>
                  </div>
                )}
                {profile.whatsapp && (
                  <a
                    href={`https://wa.me/${profile.whatsapp.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 transition hover:opacity-80"
                  >
                    <svg className="h-4 w-4 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                    <span className="text-sm font-black text-[#25D366]">{profile.whatsapp}</span>
                  </a>
                )}
              </div>

              {(profile.profession || profile.city || profile.interests || Object.keys(socialLinks).length > 0) && (
                <div className="mt-4 space-y-3 rounded-2xl border border-white/8 bg-white/[0.035] p-4 text-right">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-white/65">
                    {profile.profession && <span className="flex items-center gap-1.5"><BriefcaseBusiness className="h-3.5 w-3.5 text-[#FFD015]" />{profile.profession}</span>}
                    {profile.city && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#FFD015]" />{profile.city}</span>}
                  </div>
                  {profile.interests && <p className="text-xs leading-relaxed text-white/60"><span className="font-black text-[#FFD015]">الاهتمامات: </span>{profile.interests}</p>}
                  {Object.keys(socialLinks).length > 0 && <div className="flex flex-wrap gap-2">{Object.entries(socialLinks).map(([name, url]) => <a key={name} href={url.startsWith("http") ? url : `https://${url}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-black text-white/75 transition hover:border-[#FFD015]/40 hover:text-[#FFD015]"><SocialIcon name={name} />{name}</a>)}</div>}
                </div>
              )}

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#FFD015]/10 bg-[#FFD015]/[0.04] p-3 text-center">
                <div><BarChart3 className="mx-auto mb-1 h-4 w-4 text-[#FFD015]" /><span className="block text-sm font-black text-white">{profileStats?.views ?? profile.profileViewsCount ?? 0}</span><span className="text-[10px] text-white/45">مشاهدة الملف</span></div>
                <div><Heart className="mx-auto mb-1 h-4 w-4 text-pink-300" /><span className="block text-sm font-black text-white">{profileStats?.likes ?? 0}</span><span className="text-[10px] text-white/45">تفاعل</span></div>
                <div><ImageIcon className="mx-auto mb-1 h-4 w-4 text-sky-300" /><span className="block text-sm font-black text-white">{profileStats?.media ?? 0}</span><span className="text-[10px] text-white/45">وسائط</span></div>
              </div>

              <div className="mt-4 flex items-center gap-6 border-t border-white/8 pt-4 text-center">
                <button
                  onClick={() => setListOpen(listOpen === "followers" ? null : "followers")}
                  className="min-w-12 transition hover:text-[#FFD015]"
                >
                  <span className="block text-lg font-black text-white">{followers}</span>
                  <span className="text-xs text-white/50">متابِع</span>
                </button>
                <button
                  onClick={() => setListOpen(listOpen === "following" ? null : "following")}
                  className="min-w-12 transition hover:text-[#FFD015]"
                >
                  <span className="block text-lg font-black text-white">{following}</span>
                  <span className="text-xs text-white/50">يتابع</span>
                </button>
                {isOwner && (
                  <div className="ms-auto flex items-center gap-2">
                    <button
                      onClick={() => setTab(tab === "mentions" ? "posts" : "mentions")}
                      className={"flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black transition " + (tab === "mentions" ? "bg-[#FFD015] text-[#0b0e30]" : "bg-white/5 text-white hover:bg-white/10")}
                    >
                      <AtSign className={"h-3.5 w-3.5 " + (tab === "mentions" ? "text-[#0b0e30]" : "text-[#FFD015]")} />
                      الإشارات
                    </button>
                    <button
                      onClick={() => {
                        setTab(tab === "settings" ? "posts" : "settings");
                      }}
                      className={"flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black transition " + (tab === "settings" ? "bg-[#FFD015] text-[#0b0e30]" : "bg-white/5 text-white hover:bg-white/10")}
                    >
                      <Lock className={"h-3.5 w-3.5 " + (tab === "settings" ? "text-[#0b0e30]" : "text-[#FFD015]")} />
                      الإعدادات
                    </button>
                  </div>
                )}
              </div>
            </div>
            <nav className="mt-4 flex flex-wrap gap-2 border-t border-white/8 pt-4" aria-label="تبويبات الملف الشخصي">
              {([
                ["posts", "المنشورات", ImageIcon], ["media", "الوسائط", Video], ["likes", "الإعجابات", Heart], ["stories", "القصص", Bell], ["projects", "المشاريع", FolderOpen],
              ] as const).map(([key, label, Icon]) => <button key={key} onClick={() => setTab(key)} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black transition ${tab === key ? "bg-[#FFD015] text-[#0b0e30]" : "bg-white/5 text-white/60 hover:bg-white/10"}`}><Icon className="h-3.5 w-3.5" />{label}</button>)}
            </nav>
          </section>

          {/* Follow lists dialog (followers / following with unfollow) */}
          <FollowListDialog
            open={listOpen !== null}
            onOpenChange={o => { if (!o) setListOpen(null); }}
            targetUserId={profile!.id}
            kind={listOpen ?? "followers"}
            title={listOpen === "following" ? "يتابع" : "المتابعون"}
          />

          {/* Avatar cropper dialog */}
          {isOwner && (
            <Dialog open={!!cropSrc} onOpenChange={o => { if (!o) { setCropSrc(null); setZoom(1); setCrop({ x: 0, y: 0 }); } }}>
              <DialogContent dir="rtl" className="max-w-md rounded-3xl border-[#FFD015]/15 bg-[#0b0e30]" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
                <DialogHeader>
                  <DialogTitle className="text-right font-black text-white">ضبط صورة الملف الشخصي</DialogTitle>
                </DialogHeader>
                {cropSrc && (
                  <div className="space-y-4">
                    <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40">
                      <Cropper
                        image={cropSrc}
                        crop={crop}
                        zoom={zoom}
                        aspect={1}
                        cropShape="round"
                        showGrid={false}
                        onCropChange={setCrop}
                        onZoomChange={setZoom}
                        onCropComplete={onCropComplete}
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-black text-[#FFD015]">التقريب</p>
                      <Slider value={[zoom]} min={1} max={3} step={0.05} onValueChange={v => setZoom(v[0])} />
                      <p className="text-xs font-black text-[#FFD015]">الإزاحة أفقيًا</p>
                      <Slider value={[crop.x]} min={-200} max={200} step={1} onValueChange={v => setCrop(c => ({ ...c, x: v[0] }))} />
                      <p className="text-xs font-black text-[#FFD015]">الإزاحة عموديًا</p>
                      <Slider value={[crop.y]} min={-200} max={200} step={1} onValueChange={v => setCrop(c => ({ ...c, y: v[0] }))} />
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => { setCropSrc(null); setZoom(1); setCrop({ x: 0, y: 0 }); }}
                        className="flex-1 rounded-xl border border-white/10 bg-white/5 px-5 py-3 font-black text-white/75 transition hover:border-white/25"
                      >
                        إلغاء
                      </button>
                      <button
                        onClick={saveCropped}
                        disabled={uploading || avatarMutation.isPending}
                        className="flex-1 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3 font-black text-[#FFD015] transition hover:from-[#2a2ea8] disabled:opacity-60"
                      >
                        {uploading || avatarMutation.isPending ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "حفظ الصورة"}
                      </button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>
          )}

          {/* Cover cropper dialog */}
          {isOwner && (
            <Dialog open={!!coverSrc} onOpenChange={o => { if (!o) { setCoverSrc(null); setCoverZoom(1); setCoverCrop({ x: 0, y: 0 }); } }}>
              <DialogContent dir="rtl" className="max-w-md rounded-3xl border-[#FFD015]/15 bg-[#0b0e30]" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
                <DialogHeader>
                  <DialogTitle className="text-right font-black text-white">ضبط غلاف الملف الشخصي</DialogTitle>
                  <p className="text-right text-xs text-white/55">إن كانت الصورة صغيرة، تتم محاذاة القص تلقائيًا على الوجه</p>
                </DialogHeader>
                {coverSrc && (
                  <div className="space-y-4">
                    <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40">
                      <Cropper
                        image={coverSrc}
                        crop={coverCrop}
                        zoom={coverZoom}
                        aspect={3}
                        showGrid={false}
                        onCropChange={setCoverCrop}
                        onZoomChange={setCoverZoom}
                        onCropComplete={onCoverCropComplete}
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-black text-[#FFD015]">التقريب</p>
                      <Slider value={[coverZoom]} min={1} max={3} step={0.05} onValueChange={v => setCoverZoom(v[0])} />
                      <p className="text-xs font-black text-[#FFD015]">الإزاحة أفقيًا</p>
                      <Slider value={[coverCrop.x]} min={-400} max={400} step={1} onValueChange={v => setCoverCrop(c => ({ ...c, x: v[0] }))} />
                      <p className="text-xs font-black text-[#FFD015]">الإزاحة عموديًا</p>
                      <Slider value={[coverCrop.y]} min={-200} max={200} step={1} onValueChange={v => setCoverCrop(c => ({ ...c, y: v[0] }))} />
                      <p className="text-xs font-black text-[#FFD015]">معاينة النتيجة النهائية</p>
                      <div className="relative h-24 w-full overflow-hidden rounded-xl border border-white/10 bg-black/40">
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundImage: `url(${coverSrc})`,
                            backgroundSize: `${coverZoom * 100}%`,
                            backgroundRepeat: "no-repeat",
                            backgroundPosition: `${50 - coverCrop.x / 3}% ${50 - coverCrop.y / 3}%`,
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => { setCoverSrc(null); setCoverZoom(1); setCoverCrop({ x: 0, y: 0 }); }}
                        className="flex-1 rounded-xl border border-white/10 bg-white/5 px-5 py-3 font-black text-white/75 transition hover:border-white/25"
                      >
                        إلغاء
                      </button>
                      <button
                        onClick={saveCover}
                        disabled={uploading || coverMutation.isPending}
                        className="flex-1 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3 font-black text-[#FFD015] transition hover:from-[#2a2ea8] disabled:opacity-60"
                      >
                        {uploading || coverMutation.isPending ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "حفظ الغلاف"}
                      </button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>
          )}

          {/* Settings dialog (owner) */}
          {isOwner && (
            <Dialog open={editing} onOpenChange={setEditing}>
              <DialogContent dir="rtl" className="rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
                <DialogHeader>
                  <DialogTitle className="text-right font-black text-white">تعديل الملف الشخصي</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-sm font-black text-white/80">الاسم الظاهر</label>
                    <input
                      value={displayName}
                      onChange={e => setDisplayName(e.target.value)}
                      maxLength={80}
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white outline-none transition focus:border-[#FFD015]/60"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-black text-white/80">نبذة</label>
                    <textarea
                      value={bio}
                      onChange={e => setBio(e.target.value)}
                      maxLength={300}
                      placeholder="اكتب نبذة عنك..."
                      className="min-h-20 w-full resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input value={profession} onChange={e => setProfession(e.target.value)} maxLength={100} placeholder="المهنة" className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60" />
                    <input value={city} onChange={e => setCity(e.target.value)} maxLength={100} placeholder="المدينة" className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60" />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-black text-white/80">الاهتمامات والوسوم الشخصية</label>
                    <input value={interests} onChange={e => setInterests(e.target.value)} maxLength={1000} placeholder="أخبار، رياضة، مشاريع..." className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60" />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-black text-white/80">روابط التواصل الاجتماعي</label>
                    <textarea value={socialLinksText} onChange={e => setSocialLinksText(e.target.value)} placeholder={"YouTube: https://youtube.com/...\nInstagram: https://instagram.com/..."} className="min-h-20 w-full resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-white placeholder-white/35 outline-none focus:border-[#FFD015]/60" />
                    <p className="mt-1 text-[10px] text-white/40">رابط واحد في كل سطر بصيغة المنصة: الرابط</p>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-black text-white/80">رابط خارجي (موقعك)</label>
                    <input
                      type="url"
                      value={externalLink}
                      onChange={e => setExternalLink(e.target.value)}
                      maxLength={255}
                      placeholder="https://example.com"
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-black text-white/80">رقم واتساب (اختياري)</label>
                    <input
                      type="text"
                      value={whatsapp}
                      onChange={e => setWhatsapp(e.target.value)}
                      maxLength={20}
                      placeholder="9647700000000"
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60"
                    />
                    <p className="mt-1 text-[10px] text-white/40">أدخل الرقم مع رمز الدولة بدون + أو أصفار في البداية</p>
                  </div>
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-right">
                    <label className="flex items-center justify-between text-sm text-white/75"><span className="flex items-center gap-2"><Video className="h-4 w-4 text-[#FFD015]" />تشغيل حركة الغلاف</span><input type="checkbox" checked={coverMotionEnabled} onChange={e => setCoverMotionEnabled(e.target.checked)} className="accent-[#FFD015]" /></label>
                    <label className="flex items-center justify-between text-sm text-white/75"><span className="flex items-center gap-2"><Bell className="h-4 w-4 text-[#FFD015]" />إشعارات المنشورات الجديدة</span><input type="checkbox" checked={followNotifyDefault} onChange={e => setFollowNotifyDefault(e.target.checked)} className="accent-[#FFD015]" /></label>
                    <div className="flex items-center justify-between gap-3 text-sm text-white/75"><span>آخر ظهور</span><select value={lastSeenPrivacy} onChange={e => setLastSeenPrivacy(e.target.value as typeof lastSeenPrivacy)} className="rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-1 text-xs text-white"><option value="everyone">الجميع</option><option value="followers">المتابعون</option><option value="none">لا أحد</option></select></div>
                  </div>
                  <button
                    onClick={() => updateMutation.mutate({ 
                      displayName: displayName.trim() || undefined,
                      bio: bio.trim() || undefined,
                      externalLink: externalLink.trim() || null,
                      whatsapp: whatsapp.trim() || null,
                      profession: profession.trim() || null,
                      city: city.trim() || null,
                      interests: interests.trim() || null,
                      socialLinks: socialLinksText.split("\n").map(line => line.trim()).filter(Boolean).reduce<SocialLinks>((acc, line) => {
                        const [key, ...rest] = line.split(":");
                        if (key && rest.length) acc[key.trim()] = rest.join(":").trim();
                        return acc;
                      }, {}),
                      coverMotionEnabled,
                      followNotifyDefault,
                      lastSeenPrivacy,
                      mentionPrivacy
                    })}
                    disabled={updateMutation.isPending || displayName.trim().length < 2}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3 font-black text-[#FFD015] transition hover:from-[#2a2ea8] disabled:opacity-60"
                  >
                    {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                    حفظ التغييرات
                  </button>
                  <button
                    onClick={() => updateMutation.mutate({ clearAvatar: true })}
                    disabled={updateMutation.isPending || !profile?.avatarUrl}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-black text-white/75 transition hover:border-red-400/40 hover:text-red-300 disabled:opacity-40"
                  >
                    حذف الصورة الشخصية
                  </button>
                  <p className="text-center text-xs text-white/45">
                    لتغيير صورة الملف: اضغط على الصورة الشخصية في أعلى ملفك
                  </p>
                </div>
              </DialogContent>
            </Dialog>
          )}

          {/* Password dialog (owner) */}
          {isOwner && (
            <Dialog open={tab === "settings"} onOpenChange={o => setTab(o ? "settings" : "posts")}>
              <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto rounded-3xl border-[#FFD015]/15 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
                <DialogHeader>
                  <DialogTitle className="text-right font-black text-white">الإعدادات</DialogTitle>
                </DialogHeader>
                <div className="space-y-5">
                  {/* Password */}
                  <section className="space-y-3">
                    <p className="text-sm font-black text-[#FFD015]">تغيير كلمة المرور</p>
                    <input
                      type="password"
                      value={curPwd}
                      onChange={e => setCurPwd(e.target.value)}
                      placeholder="كلمة المرور الحالية"
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60"
                    />
                    <input
                      type="password"
                      value={newPwd}
                      onChange={e => setNewPwd(e.target.value)}
                      placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)"
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/60"
                    />
                    <button
                      onClick={() => pwdMutation.mutate({ currentPassword: curPwd, newPassword: newPwd })}
                      disabled={pwdMutation.isPending || curPwd.length < 1 || newPwd.length < 6}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#222590] to-[#14165c] px-5 py-3 font-black text-[#FFD015] transition hover:from-[#2a2ea8] disabled:opacity-60"
                    >
                      {pwdMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                      تحديث كلمة المرور
                    </button>
                  </section>

                  {/* Verification journey */}
                  {isOwner && me && (
                    <section className="space-y-3">
                      <VerificationProgress verified={me.verified} followers={followers} />
                      {me.verified !== "gold" && (
                        <button
                          onClick={() => setAdOpen(true)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3b82f6]/40 bg-[#3b82f6]/10 px-5 py-3 font-black text-sky-300 transition hover:bg-[#3b82f6]/20 active:scale-[0.97]"
                        >
                          <ImageIcon className="h-4 w-4" />
                          طلب إعلان تجاري
                        </button>
                      )}
                      {(myAdStatus.data?.items ?? []).length > 0 && (
                        <ul className="space-y-2">
                          {myAdStatus.data!.items.map(r => (
                            <li key={r.id} className="flex items-center justify-between rounded-xl bg-white/5 p-3">
                              <div className="text-right">
                                <p className="text-sm font-black text-white">{r.projectName}</p>
                                <p className="text-xs text-white/50">
                                  {r.status === "pending" ? "⏳ قيد المراجعة" : r.status === "approved" ? "✅ معتمد" : r.status === "rejected" ? "❌ مرفوض" : "⌛ منتهي"}
                                  {r.status === "approved" && ` — ${r.durationLabel}`}
                                </p>
                              </div>
                              {r.status === "pending" && (
                                <button
                                  onClick={() => adCancelMutation.mutate({ requestId: r.id })}
                                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-black text-white/80 transition hover:border-red-400/40 hover:text-red-300"
                                >
                                  إلغاء
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                      {/* Mention Privacy */}
                  <section className="space-y-3">
                    <p className="text-sm font-black text-[#FFD015]">خصوصية الإشارات (@)</p>
                    <div className="grid grid-cols-1 gap-2">
                      {[
                        { id: "everyone", label: "الجميع يمكنه الإشارة إليك", desc: "سيتمكن أي مستخدم من ذكرك في منشوراته وتعليقاته" },
                        { id: "followers", label: "الأشخاص الذين تتابعهم", desc: "فقط الأشخاص الذين تتابعهم يمكنهم الإشارة إليك" },
                        { id: "none", label: "لا أحد", desc: "لن يتمكن أحد من الإشارة إليك في أي مكان" }
                      ].map(opt => (
                        <button
                          key={opt.id}
                          onClick={() => setMentionPrivacy(opt.id as any)}
                          className={`flex flex-col gap-1 rounded-xl border p-4 text-right transition ${mentionPrivacy === opt.id ? "border-[#FFD015] bg-[#FFD015]/10" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
                        >
                          <span className={`text-sm font-black ${mentionPrivacy === opt.id ? "text-[#FFD015]" : "text-white"}`}>{opt.label}</span>
                          <span className="text-[10px] text-white/40">{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Blocked users */}
                  {isOwner && <BlockedUsersSection />}
                </section>
              )}
                </div>
              </DialogContent>
            </Dialog>
          )}

          {/* Ad request dialog (blue/gold verified owners) */}
          {isOwner && (
            <Dialog open={adOpen} onOpenChange={setAdOpen}>
              <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto rounded-3xl border-[#3b82f6]/25 bg-[#0b0e30] sm:max-w-md" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#121550 60%,#0b0e30 100%)", borderColor: "rgba(59,130,246,0.25)" }}>
                <DialogHeader>
                  <DialogTitle className="text-right font-black text-white">طلب إعلان تجاري</DialogTitle>
                </DialogHeader>
                <p className="text-right text-xs text-white/50">
                  ميزة حصرية لأصحاب العلامة الزرقاء — يُراجع طلبك من الإدارة ويظهر إعلانك في الموقع كامل عند الاعتماد.
                </p>
                <div className="space-y-3">
                  <input
                    value={adProject}
                    onChange={e => setAdProject(e.target.value)}
                    placeholder="اسم المشروع أو الفعالية"
                    maxLength={120}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder-white/35 outline-none transition focus:border-[#3b82f6]/60"
                  />
                  <textarea
                    value={adBody}
                    onChange={e => setAdBody(e.target.value)}
                    placeholder="نص الإعلان (اوصف مشروعك أو فعالية)"
                    maxLength={2000}
                    className="min-h-24 w-full resize-none rounded-xl border border-white/10 bg-white/5 p-4 text-white placeholder-white/35 outline-none transition focus:border-[#3b82f6]/60"
                  />
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-sm font-bold text-white/80 transition hover:bg-white/10">
                    <ImageIcon className="h-5 w-5 text-[#3b82f6]" />
                    صورة الإعلان (اختياري)
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) { toast.error("الحد الأقصى 5 ميغابايت"); return; }
                        if (!file.type.startsWith("image/")) { toast.error("يجب أن يكون الملف صورة"); return; }
                        const url = URL.createObjectURL(file);
                        setAdPreview(url);
                        setAdFile(file);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                  {adPreview && (
                    <div className="relative">
                      <img src={adPreview} alt="معاينة الإعلان" className="max-h-40 w-full rounded-xl border border-white/10 object-cover" />
                      <button
                        onClick={() => { setAdPreview(null); setAdFile(null); }}
                        className="absolute -top-2 -left-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0b0e30] text-white ring-2 ring-white/20"
                      >
                        ×
                      </button>
                    </div>
                  )}
                  <div>
                    <p className="mb-2 text-sm font-bold text-white/70">مدة عرض الإعلان</p>
                    <div className="grid grid-cols-3 gap-2">
                      {([{ k: "3days", l: "3 أيام" }, { k: "week", l: "أسبوع" }, { k: "month", l: "شهر" }] as const).map(o => (
                        <button
                          key={o.k}
                          onClick={() => setAdDuration(o.k)}
                          className={"rounded-xl border px-3 py-2 text-sm font-black transition " + (adDuration === o.k ? "border-[#3b82f6] bg-[#3b82f6]/15 text-sky-300" : "border-white/10 bg-white/5 text-white/60 hover:bg-white/10")}
                        >
                          {o.l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!adProject.trim()) { toast.error("اكتب اسم المشروع"); return; }
                      if (adBody.trim().length < 10) { toast.error("نص الإعلان قصير جدًا (10 أحرف على الأقل)"); return; }
                      let imageUrl: string | null = null;
                      if (adFile) {
                        const res = await uploadMedia(adFile);
                        if (!res) return;
                        imageUrl = res.url;
                      }
                      adRequestMutation.mutate({ projectName: adProject.trim(), body: adBody.trim(), imageUrl, duration: adDuration });
                    }}
                    disabled={adRequestMutation.isPending || uploading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#1e3a8a] to-[#3b82f6] px-5 py-3 font-black text-white transition hover:from-[#2a4aa3] disabled:opacity-60"
                  >
                    {adRequestMutation.isPending || uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                    إرسال الطلب
                  </button>
                </div>
              </DialogContent>
            </Dialog>
          )}

                    {/* Profile content tabs */}
          <main className="mx-auto mt-5 max-w-3xl space-y-5 px-4 pb-16">
            {(postsLoading || likedPostsLoading || storiesLoading || projectsLoading || (tab === "mentions" && mentionsLoading)) && <div className="space-y-5">{[1, 2].map(i => <div key={i} className="h-40 animate-pulse rounded-3xl border border-white/10 bg-white/5" />)}</div>}

            {["posts", "media", "archive"].includes(tab) && !postsLoading && <>
              {(postsData?.items ?? []).filter(item => tab === "archive" ? item.post.isArchived : !item.post.isArchived && (tab !== "media" || !!item.post.imageUrl)).length === 0 && <div className="rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center"><Archive className="mx-auto mb-3 h-8 w-8 text-[#FFD015]/60" /><p className="font-black text-white/70">{tab === "archive" ? "الأرشيف فارغ" : tab === "media" ? "لا توجد وسائط بعد" : "لا منشورات بعد"}</p>{isOwner && tab === "posts" && <p className="mt-1 text-sm text-white/45">شارك أول منشور من هنا أو من الرئيسية!</p>}</div>}
              {(postsData?.items ?? []).filter(item => tab === "archive" ? item.post.isArchived : !item.post.isArchived && (tab !== "media" || !!item.post.imageUrl)).map(item => <PostCard key={item.post.id} item={item as PostItem} />)}
            </>}

            {tab === "likes" && !likedPostsLoading && <>{(likedPostsData?.items ?? []).length === 0 ? <div className="rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center"><Heart className="mx-auto mb-3 h-8 w-8 text-pink-300/60" /><p className="font-black text-white/70">لا توجد منشورات معجب بها بعد</p></div> : likedPostsData!.items.map(item => <PostCard key={item.post.id} item={item as PostItem} />)}</>}

            {tab === "stories" && <>
              {isOwner && profile?.id && <StoryManagementPanel userId={profile.id} />}
              <section className="space-y-4 rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-black text-white">قصص مؤقتة</h2><p className="text-xs text-white/45">صور وفيديوهات تختفي من العرض بعد 24 ساعة، مع بقاء سجل المشاهدة محفوظًا لصاحب الملف.</p></div>{isOwner && <label className="flex cursor-pointer items-center gap-2 rounded-full bg-[#FFD015] px-3 py-2 text-xs font-black text-[#0b0e30]"><Plus className="h-4 w-4" />إضافة قصة<input type="file" accept="image/*,video/*" className="hidden" onChange={e => setStoryFile(e.target.files?.[0] ?? null)} /></label>}</div>
              {storiesData?.restricted && <div className="flex items-center gap-2 rounded-2xl border border-sky-300/20 bg-sky-300/10 p-3 text-xs text-sky-100"><Lock className="h-4 w-4 shrink-0" />يعرض صاحب الملف القصص للمتابعين أو لأشخاص محددين فقط.</div>}
              {isOwner && (storyFile || editingStoryId) && <div className="space-y-3 rounded-2xl border border-[#FFD015]/15 bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-xs font-black text-[#FFD015]"><Eye className="h-4 w-4" />معاينة قبل النشر</p><button type="button" onClick={() => setStoryPreviewFullscreen(true)} className="flex items-center gap-1 rounded-full bg-[#FFD015]/15 px-3 py-1.5 text-[11px] font-black text-[#FFD015] transition hover:bg-[#FFD015]/25"><Maximize2 className="h-3.5 w-3.5" />ملء الشاشة</button></div>
                <div className="relative mx-auto aspect-[9/16] max-h-[360px] w-full max-w-[205px] overflow-hidden rounded-2xl border border-white/15 shadow-2xl" style={{ background: STORY_BACKGROUNDS[storyVisualStyle.background] }}>
                  {storyPreviewUrl && storyPreviewMediaType === "video" ? <video key={storyPreviewUrl} src={storyPreviewUrl} controls muted playsInline className="h-full w-full object-cover" style={{ filter: STORY_FILTERS[storyVisualStyle.filter] }} /> : storyPreviewUrl ? <img src={storyPreviewUrl} alt="معاينة القصة" className="h-full w-full object-cover transition" style={{ filter: STORY_FILTERS[storyVisualStyle.filter], transform: `translate(${storyVisualStyle.offsetX}%, ${storyVisualStyle.offsetY}%) scale(${storyVisualStyle.scale})` }} /> : <div className="flex h-full items-center justify-center p-5 text-center text-xs text-white/45">اختر صورة أو فيديو لمشاهدة المعاينة</div>}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3 pt-12 text-right">{storyInteractiveType === "sticker" && <span className="mb-1 block text-3xl" aria-label="ملصق القصة">{storySticker || "✨"}</span>}{storyInteractiveType === "poll" && <div className="mb-2 rounded-xl border border-sky-200/30 bg-sky-950/45 p-2"><p className="text-[11px] font-black text-white">{storyPollQuestion.trim() || "سؤال الاستطلاع"}</p>{storyPollOptions.filter(Boolean).slice(0, 4).map((option, index) => <span key={`${option}-${index}`} className="mt-1 block rounded-lg bg-white/15 px-2 py-1 text-[10px] text-white/80">{option || `الخيار ${index + 1}`}</span>)}</div>}{storyInteractiveType === "question" && <div className="mb-2 rounded-xl border border-fuchsia-200/30 bg-fuchsia-950/45 p-2 text-[11px] font-black text-white">{storyQuestionPrompt.trim() || "اكتب سؤالك هنا"}</div>}{storyCaption.trim() && <p className="font-bold leading-relaxed text-white" style={{ fontFamily: STORY_FONT_FAMILIES[storyVisualStyle.fontFamily], fontSize: `${storyVisualStyle.fontSize}px`, textAlign: storyVisualStyle.textAlign }}>{storyCaption.trim()}</p>}</div>
                </div>
                <div className="grid gap-3 rounded-xl border border-white/10 bg-black/15 p-3"><div className="flex items-center justify-between"><p className="text-xs font-black text-white">قص وتحريك الصورة</p><span className="text-[10px] text-white/45">يُطبق على الصور فقط</span></div><label className="text-[11px] text-white/65">التكبير {storyVisualStyle.scale.toFixed(1)}x<input type="range" min="1" max="2.5" step="0.1" value={storyVisualStyle.scale} onChange={e => setStoryVisualStyle(v => ({ ...v, scale: Number(e.target.value) }))} disabled={storyPreviewMediaType !== "image"} className="w-full accent-[#FFD015]" /></label><div className="grid grid-cols-2 gap-2"><label className="text-[11px] text-white/65">تحريك أفقي<input type="range" min="-50" max="50" value={storyVisualStyle.offsetX} onChange={e => setStoryVisualStyle(v => ({ ...v, offsetX: Number(e.target.value) }))} disabled={storyPreviewMediaType !== "image"} className="w-full accent-[#FFD015]" /></label><label className="text-[11px] text-white/65">تحريك رأسي<input type="range" min="-50" max="50" value={storyVisualStyle.offsetY} onChange={e => setStoryVisualStyle(v => ({ ...v, offsetY: Number(e.target.value) }))} disabled={storyPreviewMediaType !== "image"} className="w-full accent-[#FFD015]" /></label></div><button type="button" onClick={() => setStoryVisualStyle(v => ({ ...v, scale: 1, offsetX: 0, offsetY: 0 }))} className="justify-self-start text-[11px] font-black text-white/55 hover:text-[#FFD015]">إعادة ضبط القص</button></div>
                <div className="grid gap-2 rounded-xl border border-white/10 bg-black/15 p-3"><p className="text-xs font-black text-white">خلفية النص</p><div className="flex flex-wrap gap-2">{(Object.keys(STORY_BACKGROUNDS) as StoryVisualStyle["background"][]).map(background => <button type="button" key={background} onClick={() => setStoryVisualStyle(v => ({ ...v, background }))} className={`h-8 w-8 rounded-full border-2 ${storyVisualStyle.background === background ? "border-[#FFD015] ring-2 ring-[#FFD015]/30" : "border-white/20"}`} style={{ background: STORY_BACKGROUNDS[background] }} aria-label={`خلفية ${background}`} />)}</div><p className="text-xs font-black text-white">فلتر الألوان</p><select value={storyVisualStyle.filter} onChange={e => setStoryVisualStyle(v => ({ ...v, filter: e.target.value as StoryVisualStyle["filter"] }))} className="rounded-xl border border-white/10 bg-[#10143c] px-3 py-2 text-xs text-white outline-none"><option value="none">بدون فلتر</option><option value="cinema">سينمائي</option><option value="mono">أبيض وأسود</option><option value="warm">دافئ</option><option value="cool">بارد</option><option value="vivid">حيوي</option></select></div>
                <div className="flex items-center justify-between gap-2"><p className="text-xs text-white/70">{storyFile?.name ?? (editingStoryId ? "تحرير قصة محفوظة" : "")}</p>{editingStoryId && <button type="button" onClick={resetStoryComposer} className="rounded-full p-1 text-white/50 transition hover:bg-white/10 hover:text-white" aria-label="إلغاء تحرير القصة"><X className="h-4 w-4" /></button>}</div>
                <input value={storyCaption} onChange={e => setStoryCaption(e.target.value)} placeholder="وصف قصير (اختياري)" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" /><div className="grid gap-2 sm:grid-cols-3"><select value={storyStatus} onChange={e => setStoryStatus(e.target.value as "draft" | "scheduled" | "published")} className="rounded-xl border border-white/10 bg-[#10143c] px-3 py-2 text-xs text-white outline-none"><option value="published">نشر الآن</option><option value="draft">حفظ كمسودة</option><option value="scheduled">جدولة النشر</option></select>{storyStatus === "scheduled" && <input type="datetime-local" value={storyScheduledAt} onChange={e => setStoryScheduledAt(e.target.value)} min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)} className="rounded-xl border border-white/10 bg-[#10143c] px-3 py-2 text-xs text-white outline-none" />}<select value={storyInteractiveType} onChange={e => setStoryInteractiveType(e.target.value as "none" | "sticker" | "poll" | "question")} className="rounded-xl border border-white/10 bg-[#10143c] px-3 py-2 text-xs text-white outline-none"><option value="none">بدون عنصر تفاعلي</option><option value="sticker">ملصق</option><option value="poll">استطلاع</option><option value="question">صندوق أسئلة</option></select></div>{storyInteractiveType === "sticker" && <input value={storySticker} onChange={e => setStorySticker(e.target.value)} maxLength={40} placeholder="أدخل الملصق أو الرمز" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />}{storyInteractiveType === "poll" && <div className="space-y-2 rounded-xl border border-white/10 p-2"><input value={storyPollQuestion} onChange={e => setStoryPollQuestion(e.target.value)} placeholder="سؤال الاستطلاع" className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />{storyPollOptions.map((option, index) => <input key={index} value={option} onChange={e => setStoryPollOptions(items => items.map((item, itemIndex) => itemIndex === index ? e.target.value : item))} placeholder={`الخيار ${index + 1}`} className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />)}{storyPollOptions.length < 4 && <button type="button" onClick={() => setStoryPollOptions(items => [...items, ""])} className="text-xs font-black text-[#FFD015]">+ إضافة خيار</button>}</div>}{storyInteractiveType === "question" && <input value={storyQuestionPrompt} onChange={e => setStoryQuestionPrompt(e.target.value)} placeholder="ما السؤال الذي تريد طرحه؟" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />}<section className="space-y-3 rounded-2xl border border-white/10 bg-black/15 p-3" aria-label="أدوات مظهر القصة">
  <div className="flex items-center justify-between gap-2"><p className="text-xs font-black text-white">قوالب المظهر</p><span className="text-[10px] text-white/40">تطبيق فوري</span></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{STORY_STYLE_PRESETS.map(preset => <button key={preset.id} type="button" onClick={() => setStoryVisualStyle(style => ({ ...style, ...preset.style }))} className="rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-black text-white/80 transition hover:border-[#FFD015]/50 hover:bg-[#FFD015]/10">{preset.name}</button>)}</div>
  {personalStoryTemplates.length > 0 && <div className="flex flex-wrap gap-2">{personalStoryTemplates.map((template, index) => <button key={`${template.name}-${index}`} type="button" onClick={() => setStoryVisualStyle(style => ({ ...style, background: template.background as StoryVisualStyle["background"], filter: template.filter as StoryVisualStyle["filter"], fontFamily: template.fontFamily as StoryVisualStyle["fontFamily"], fontSize: template.fontSize, textAlign: template.textAlign }))} className="rounded-full border border-sky-300/20 bg-sky-300/10 px-3 py-1.5 text-[11px] font-black text-sky-100">{template.name}</button>)}</div>}
  <div className="grid gap-2 sm:grid-cols-2"><label className="text-[11px] text-white/60">حجم النص<input type="range" min="12" max="48" step="1" value={storyVisualStyle.fontSize} onChange={e => setStoryVisualStyle(style => ({ ...style, fontSize: Number(e.target.value) }))} className="mt-1 w-full accent-[#FFD015]" /><span className="text-[#FFD015]">{storyVisualStyle.fontSize}px</span></label><label className="text-[11px] text-white/60">نوع الخط<select value={storyVisualStyle.fontFamily} onChange={e => setStoryVisualStyle(style => ({ ...style, fontFamily: e.target.value as StoryVisualStyle["fontFamily"] }))} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0e30] px-2 py-2 text-xs text-white"><option value="sans">حديث</option><option value="serif">كلاسيكي</option><option value="mono">تقني</option><option value="display">عريض</option></select></label></div>
  <div className="flex flex-wrap items-center gap-2"><span className="text-[11px] text-white/60">محاذاة النص</span>{([['right','يمين'],['center','وسط'],['left','يسار']] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setStoryVisualStyle(style => ({ ...style, textAlign: value }))} className={`rounded-lg px-3 py-1.5 text-[11px] font-black ${storyVisualStyle.textAlign === value ? 'bg-[#FFD015] text-[#0b0e30]' : 'bg-white/10 text-white/70'}`}>{label}</button>)}</div>
  <div className="flex flex-wrap items-center gap-2"><input value={storyTemplateName} onChange={e => setStoryTemplateName(e.target.value)} maxLength={40} placeholder="اسم قالبك الشخصي" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white outline-none" /><button type="button" disabled={!storyTemplateName.trim() || storyStyleTemplatesMutation.isPending} onClick={() => storyStyleTemplatesMutation.mutate({ templates: [...personalStoryTemplates.map(template => ({ name: template.name, background: template.background, filter: template.filter, fontFamily: template.fontFamily, fontSize: template.fontSize, textAlign: template.textAlign })), { name: storyTemplateName.trim(), background: storyVisualStyle.background, filter: storyVisualStyle.filter, fontFamily: storyVisualStyle.fontFamily, fontSize: storyVisualStyle.fontSize, textAlign: storyVisualStyle.textAlign }] })} className="rounded-lg bg-[#FFD015]/15 px-3 py-2 text-[11px] font-black text-[#FFD015] disabled:opacity-40">حفظ كقالب</button></div>
</section>
<button disabled={storyMutation.isPending || storyUpdateMutation.isPending || uploading || (storyStatus === "scheduled" && !storyScheduledAt)} onClick={async () => { const uploaded = storyFile ? await uploadMedia(storyFile) : null; if (storyFile && !uploaded) return; const style = { ...storyVisualStyle }; const interactive = storyInteractiveType === "sticker" ? { type: "sticker" as const, sticker: storySticker.trim(), style } : storyInteractiveType === "poll" ? { type: "poll" as const, question: storyPollQuestion.trim(), options: storyPollOptions.map(option => option.trim()).filter(Boolean), style } : storyInteractiveType === "question" ? { type: "question" as const, prompt: storyQuestionPrompt.trim(), style } : { type: "none" as const, style }; if (editingStoryId) { storyUpdateMutation.mutate({ storyId: editingStoryId, mediaUrl: uploaded?.url, mediaType: uploaded ? (storyFile?.type.startsWith("video") ? "video" : "image") : undefined, caption: storyCaption.trim() || null, status: storyStatus, scheduledAt: storyStatus === "scheduled" ? new Date(storyScheduledAt) : null, interactive }); } else if (uploaded && storyFile) { storyMutation.mutate({ mediaUrl: uploaded.url, mediaType: storyFile.type.startsWith("video") ? "video" : "image", caption: storyCaption.trim() || null, status: storyStatus, scheduledAt: storyStatus === "scheduled" ? new Date(storyScheduledAt) : null, interactive }); } }} className="w-full rounded-xl bg-[#222590] px-4 py-2 text-sm font-black text-[#FFD015] disabled:opacity-50">{storyMutation.isPending || storyUpdateMutation.isPending || uploading ? "جارٍ تجهيز القصة..." : editingStoryId ? "حفظ تعديلات القصة" : storyStatus === "draft" ? "حفظ المسودة" : storyStatus === "scheduled" ? "تأكيد الجدولة" : "نشر القصة"}</button>
              </div>}
              <Dialog open={storyPreviewFullscreen} onOpenChange={setStoryPreviewFullscreen}><DialogContent className="max-w-md border-white/10 bg-[#070922] p-4 text-white"><DialogHeader><DialogTitle className="text-right text-[#FFD015]">المعاينة الكاملة قبل النشر</DialogTitle></DialogHeader><div className="relative mx-auto aspect-[9/16] max-h-[72vh] w-full max-w-[360px] overflow-hidden rounded-3xl border border-white/15 shadow-2xl" style={{ background: STORY_BACKGROUNDS[storyVisualStyle.background] }}>{storyPreviewUrl && storyPreviewMediaType === "video" ? <video key={storyPreviewUrl} src={storyPreviewUrl} controls muted playsInline className="h-full w-full object-cover" style={{ filter: STORY_FILTERS[storyVisualStyle.filter] }} /> : storyPreviewUrl ? <img src={storyPreviewUrl} alt="المعاينة الكاملة للقصة" className="h-full w-full object-cover" style={{ filter: STORY_FILTERS[storyVisualStyle.filter], transform: `translate(${storyVisualStyle.offsetX}%, ${storyVisualStyle.offsetY}%) scale(${storyVisualStyle.scale})` }} /> : <div className="flex h-full items-center justify-center text-sm text-white/50">لا يوجد وسيط للمعاينة</div>}<div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-5 pt-16 text-right">{storyInteractiveType === "sticker" && <span className="mb-2 block text-5xl">{storySticker || "✨"}</span>}{storyInteractiveType === "poll" && <div className="mb-2 rounded-2xl bg-sky-950/70 p-3"><p className="font-black">{storyPollQuestion.trim() || "سؤال الاستطلاع"}</p>{storyPollOptions.filter(Boolean).map(option => <span key={option} className="mt-1 block rounded-lg bg-white/15 px-2 py-1 text-xs">{option}</span>)}</div>}{storyInteractiveType === "question" && <div className="mb-2 rounded-2xl bg-fuchsia-950/70 p-3 font-black">{storyQuestionPrompt.trim() || "اكتب سؤالك هنا"}</div>}{storyCaption.trim() && <p className="font-bold" style={{ fontFamily: STORY_FONT_FAMILIES[storyVisualStyle.fontFamily], fontSize: `${storyVisualStyle.fontSize}px`, textAlign: storyVisualStyle.textAlign }}>{storyCaption.trim()}</p>}</div></div></DialogContent></Dialog>
              {(storiesData?.items ?? []).length === 0 ? <p className="py-8 text-center text-sm text-white/45">{storiesData?.restricted ? "هذه القصص متاحة للمتابعين فقط" : "لا توجد قصص متاحة حاليًا"}</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{storiesData!.items.map(story => <div key={story.id} className="group relative overflow-hidden rounded-2xl border border-white/10 bg-black/30 text-right"><button type="button" onClick={() => { setActiveStoryId(story.id); if (!isOwner && isAuthenticated) storyViewMutation.mutate({ storyId: story.id }); }} className="block w-full text-right"><div className="relative aspect-[3/4] w-full overflow-hidden">{story.mediaType === "video" ? <video src={story.mediaUrl} muted playsInline className="h-full w-full object-cover transition group-hover:scale-105" /> : <img src={story.mediaUrl} alt={story.caption ?? "قصة"} className="h-full w-full object-cover transition group-hover:scale-105" />}<span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-[10px] text-white"><Eye className="mr-1 inline h-3 w-3" />عرض</span>{isOwner && story.status !== "published" && <span className="absolute left-2 top-2 rounded-full bg-[#FFD015] px-2 py-1 text-[10px] font-black text-[#0b0e30]">{story.status === "draft" ? "مسودة" : story.status === "scheduled" ? "مجدولة" : "مؤرشفة"}</span>}</div><span className="absolute inset-x-2 bottom-2 rounded-lg bg-black/60 px-2 py-1 text-[10px] text-white">{story.caption || "قصة لمة"}{story.status === "scheduled" && story.scheduledAt && <span className="block text-[#FFD015]">{new Date(story.scheduledAt).toLocaleString("ar-IQ", { dateStyle: "short", timeStyle: "short" })}</span>}</span></button>{isOwner && <div className="flex items-center gap-1 border-t border-white/10 bg-black/20 p-2">{story.status !== "published" && <button type="button" onClick={() => beginStoryEdit(story)} className="flex-1 rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-black text-white transition hover:bg-white/15">تحرير</button>}{story.status === "draft" && <button type="button" disabled={storyUpdateMutation.isPending} onClick={() => { beginStoryEdit(story); setStoryStatus("published"); setTimeout(() => storyUpdateMutation.mutate({ storyId: story.id, status: "published", scheduledAt: null }), 0); }} className="flex-1 rounded-lg bg-[#FFD015]/15 px-2 py-1.5 text-[10px] font-black text-[#FFD015] transition hover:bg-[#FFD015]/25 disabled:opacity-50">نشر</button>}{story.status === "scheduled" && <button type="button" disabled={storyUpdateMutation.isPending} onClick={() => storyUpdateMutation.mutate({ storyId: story.id, status: "draft", scheduledAt: null })} className="flex-1 rounded-lg bg-sky-300/10 px-2 py-1.5 text-[10px] font-black text-sky-100 transition hover:bg-sky-300/20 disabled:opacity-50">إلغاء الجدولة</button>}{story.status === "published" && <button type="button" onClick={() => storyUpdateMutation.mutate({ storyId: story.id, status: "archived", scheduledAt: null })} className="flex-1 rounded-lg bg-white/10 px-2 py-1.5 text-[10px] font-black text-white/70 transition hover:bg-white/15">أرشفة</button>}</div>}</div>)}</div>}
              {isOwner && <div className="rounded-2xl border border-[#FFD015]/20 bg-[#FFD015]/5 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-black text-[#FFD015]">تحليلات القصص</h3><p className="text-xs text-white/50">المشاهدات الفريدة والتفاعلات محفوظة بشكل تراكمي ولا تكشف إلا لصاحب الملف.</p></div><div className="flex gap-2 text-xs"><span className="rounded-full bg-white/10 px-3 py-1.5 text-white/80">{storyAnalytics?.totalViews ?? 0} مشاهدة</span><span className="rounded-full bg-white/10 px-3 py-1.5 text-white/80">{storyAnalytics?.uniqueViewers ?? 0} مشاهد فريد</span></div></div>{storyAnalyticsLoading ? <div className="mt-3 h-12 animate-pulse rounded-xl bg-white/10" /> : <div className="mt-3 space-y-2">{(storyAnalytics?.items ?? []).map(item => <details key={item.story.id} className="rounded-xl bg-black/20 p-3"><summary className="cursor-pointer list-none text-xs font-black text-white">{item.story.caption || "قصة دون عنوان"} <span className="text-[#FFD015]">• {item.views} مشاهدة</span></summary><div className="mt-2 flex flex-wrap gap-2">{item.viewers.length ? item.viewers.map(viewer => <span key={`${item.story.id}-${viewer.id}`} className="rounded-full bg-white/10 px-2 py-1 text-[11px] text-white/70">{viewer.displayName || `@${viewer.username}`}</span>) : <span className="text-[11px] text-white/40">لم تُسجل مشاهدات بعد</span>}</div></details>)}</div>}</div>}
            </section>

            <Dialog open={!!activeStory} onOpenChange={open => { if (!open) { setActiveStoryId(null); setStoryReplyText(""); } }}>
              <DialogContent dir="rtl" className="max-w-4xl overflow-hidden rounded-[2rem] border-white/10 bg-[#080b27] p-0 text-white">
                <DialogTitle className="sr-only">عارض قصة لمة</DialogTitle>
                {activeStory && <div className="grid min-h-[min(78vh,680px)] md:grid-cols-[minmax(0,1fr)_300px]">
                  <div className="relative flex min-h-[420px] select-none items-center justify-center bg-black/40 p-4 sm:p-8" onPointerDown={handleStoryPointerDown} onPointerMove={handleStoryPointerMove} onPointerUp={handleStoryPointerUp} onPointerCancel={handleStoryPointerUp} onPointerLeave={handleStoryPointerUp}><div className="absolute inset-x-4 top-3 z-10 flex items-center gap-2 sm:inset-x-8"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="تقدم القصة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(storyProgress)}><div className="h-full rounded-full bg-[#FFD015] transition-[width] duration-100" style={{ width: `${storyProgress}%` }} /></div><span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-black text-white/80">{activeStoryIndex + 1}/{storiesData?.items.length ?? 0}</span></div>{storyHoldFeedback && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/10"><div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border border-[#FFD015]/60 bg-black/60 text-[#FFD015] shadow-2xl shadow-[#FFD015]/20 motion-safe:animate-pulse"><Pause className="h-7 w-7" /><span className="mt-1 text-[10px] font-black text-white">متوقف مؤقتًا</span></div></div>}{storyMediaLoading && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"><div className="rounded-full bg-black/65 p-3 text-[#FFD015] shadow-xl"><Loader2 className="h-6 w-6 animate-spin" aria-label="جار تحميل القصة" /></div></div>}{storyMediaError && <div className="absolute inset-x-6 bottom-6 z-20 rounded-2xl border border-red-300/30 bg-red-950/80 p-4 text-center text-sm text-red-100">تعذر تحميل هذه القصة حاليًا.</div>}{activeStory.mediaType === "video" ? <video ref={storyVideoRef} src={activeStory.mediaUrl} controls autoPlay playsInline muted={storyMuted} onLoadStart={() => setStoryMediaLoading(true)} onLoadedData={() => setStoryMediaLoading(false)} onError={() => { setStoryMediaLoading(false); setStoryMediaError(true); }} onTimeUpdate={event => { const duration = event.currentTarget.duration; if (Number.isFinite(duration) && duration > 0) setStoryProgress((event.currentTarget.currentTime / duration) * 100); }} onEnded={advanceStory} className="max-h-[70vh] max-w-full rounded-2xl object-contain" /> : <img src={activeStory.mediaUrl} alt={activeStory.caption ?? "قصة"} onLoad={() => setStoryMediaLoading(false)} onError={() => { setStoryMediaLoading(false); setStoryMediaError(true); }} className="max-h-[70vh] max-w-full rounded-2xl object-contain" />}<div className="absolute left-3 top-3 z-20 flex items-center gap-2"><button type="button" aria-label={storyMuted ? "تشغيل الصوت" : "كتم الصوت"} onPointerDown={event => event.stopPropagation()} onClick={() => setStoryMuted(value => !value)} className="rounded-full bg-black/60 p-2 text-white transition hover:bg-black/80">{storyMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>{storyPaused && <span className="rounded-full bg-black/60 px-2 py-1 text-[10px] font-black text-white"><Pause className="mr-1 inline h-3 w-3" />متوقف مؤقتًا</span>}</div><button type="button" aria-label="إغلاق" onPointerDown={event => event.stopPropagation()} onClick={() => setActiveStoryId(null)} className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white transition hover:bg-black/80"><X className="h-4 w-4" /></button>{activeStoryIndex > 0 && <button type="button" aria-label="القصة السابقة" onPointerDown={event => event.stopPropagation()} onClick={() => setActiveStoryId(storiesData!.items[activeStoryIndex - 1].id)} className="absolute right-3 top-1/2 rounded-full bg-black/60 p-2 text-white"><ChevronRight className="h-5 w-5" /></button>}{activeStoryIndex >= 0 && activeStoryIndex < (storiesData?.items.length ?? 0) - 1 && <button type="button" aria-label="القصة التالية" onPointerDown={event => event.stopPropagation()} onClick={() => setActiveStoryId(storiesData!.items[activeStoryIndex + 1].id)} className="absolute left-3 top-1/2 rounded-full bg-black/60 p-2 text-white"><ChevronLeft className="h-5 w-5" /></button>}</div>
                  <div className="flex flex-col border-t border-white/10 bg-[#0b0e30] p-5 md:border-r md:border-t-0"><div className="mb-4"><p className="font-black text-white">{activeStory.caption || "قصة لمة"}</p><p className="mt-1 text-xs text-white/45">تفاعل مع القصة أو أرسل ردًا خاصًا إلى صاحب الملف.</p></div>{activeInteractive?.type === "sticker" && <div className="mb-4 rounded-2xl border border-[#FFD015]/20 bg-[#FFD015]/10 p-5 text-center"><span className="text-5xl" aria-label="ملصق القصة">{activeInteractive.sticker}</span></div>}{activeInteractive?.type === "poll" && <div className="mb-4 rounded-2xl border border-sky-300/20 bg-sky-300/10 p-4"><p className="mb-3 text-sm font-black text-white">{activeInteractive.question}</p>{!isOwner ? <div className="grid gap-2">{(activeInteractive.options ?? []).map(option => <button key={option} type="button" disabled={!isAuthenticated || storyResponseMutation.isPending} onClick={() => storyResponseMutation.mutate({ storyId: activeStory.id, value: option })} className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-right text-xs font-black text-white transition hover:border-[#FFD015]/60 hover:bg-[#FFD015]/10 disabled:opacity-50">{option}</button>)}</div> : <div className="space-y-1 text-xs text-white/65">{(storyInteractions?.responses ?? []).filter(item => item.kind === "vote").map(item => <p key={`${item.id}-${item.createdAt}`}>{item.displayName || `@${item.username}`} — {item.value}</p>)}{!(storyInteractions?.responses ?? []).some(item => item.kind === "vote") && <p>لم تصل أصوات بعد</p>}</div>}</div>}{activeInteractive?.type === "question" && <div className="mb-4 rounded-2xl border border-fuchsia-300/20 bg-fuchsia-300/10 p-4"><p className="mb-3 text-sm font-black text-white">{activeInteractive.prompt}</p>{!isOwner ? <div className="flex gap-2"><input value={storyResponse} onChange={e => setStoryResponse(e.target.value)} maxLength={500} placeholder="اكتب إجابتك..." className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-white outline-none" /><button type="button" disabled={!storyResponse.trim() || storyResponseMutation.isPending} onClick={() => storyResponseMutation.mutate({ storyId: activeStory.id, value: storyResponse.trim() })} className="rounded-xl bg-[#FFD015] px-3 py-2 text-xs font-black text-[#0b0e30] disabled:opacity-50">إرسال</button></div> : <div className="space-y-1 text-xs text-white/65">{(storyInteractions?.responses ?? []).filter(item => item.kind === "question").map(item => <p key={`${item.id}-${item.createdAt}`}>{item.displayName || `@${item.username}`} — {item.value}</p>)}{!(storyInteractions?.responses ?? []).some(item => item.kind === "question") && <p>لم تصل إجابات بعد</p>}</div>}</div>}{isAuthenticated && !isOwner ? <><div className="grid grid-cols-6 gap-2">{["❤️", "👏", "😂", "🔥", "😮", "😢"].map(reaction => <button key={reaction} type="button" aria-label={`تفاعل ${reaction}`} disabled={storyReactMutation.isPending} onClick={() => storyReactMutation.mutate({ storyId: activeStory.id, reaction: reaction as "❤️" | "👏" | "😂" | "🔥" | "😮" | "😢" })} className="rounded-xl bg-white/5 py-2 text-lg transition hover:bg-[#FFD015]/15 active:scale-95">{reaction}</button>)}</div><div className="mt-4 flex-1 space-y-2 overflow-y-auto rounded-2xl bg-white/5 p-3"><div className="flex flex-wrap gap-2">{(storyInteractions?.reactions ?? []).map(item => <span key={item.reaction} className="rounded-full bg-[#FFD015]/10 px-2.5 py-1 text-xs text-[#FFD015]">{item.reaction} {item.count}</span>)}</div>{(storyInteractions?.replies ?? []).length === 0 ? <p className="py-8 text-center text-xs text-white/35">كن أول من يرسل ردًا</p> : storyInteractions!.replies.map(reply => <div key={`${reply.id}-${reply.createdAt}`} className="rounded-xl bg-black/20 p-2"><p className="text-[11px] font-black text-white">{reply.displayName || `@${reply.username}`}</p><p className="mt-1 text-xs text-white/70">{reply.text}</p></div>)}</div><div className="mt-3 flex items-center gap-2"><input value={storyReplyText} onChange={e => setStoryReplyText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && storyReplyText.trim()) storyReplyMutation.mutate({ storyId: activeStory.id, text: storyReplyText.trim() }); }} placeholder="اكتب ردًا خاصًا..." className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white outline-none" /><button type="button" aria-label="إرسال الرد" disabled={!storyReplyText.trim() || storyReplyMutation.isPending} onClick={() => storyReplyMutation.mutate({ storyId: activeStory.id, text: storyReplyText.trim() })} className="rounded-xl bg-[#FFD015] p-2 text-[#0b0e30] disabled:opacity-50"><Send className="h-4 w-4" /></button></div></> : <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-xs leading-relaxed text-white/55"><Eye className="mb-2 h-5 w-5 text-[#FFD015]" />أنت تشاهد قصتك الخاصة. تعرض لوحة التحليلات لصاحب الملف المشاهدات والتفاعلات المحفوظة دون كشفها للزوار.</div>}</div>
                </div>}
              </DialogContent>
            </Dialog></>}

            {tab === "projects" && <section className="space-y-4 rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-5"><div><h2 className="font-black text-white">المشاريع الموثقة</h2><p className="text-xs text-white/45">روابط الأعمال والمشاريع التي يختار صاحب الملف إبرازها</p></div>{isOwner && <div className="grid gap-2 rounded-2xl bg-white/5 p-3"><input value={projectTitle} onChange={e => setProjectTitle(e.target.value)} placeholder="اسم المشروع" className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" /><textarea value={projectDescription} onChange={e => setProjectDescription(e.target.value)} placeholder="وصف مختصر" className="min-h-16 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" /><input value={projectUrl} onChange={e => setProjectUrl(e.target.value)} placeholder="https://example.com" className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" /><label className="cursor-pointer rounded-xl border border-dashed border-white/15 px-3 py-2 text-xs text-white/60">صورة المشروع<input type="file" accept="image/*" className="hidden" onChange={e => setProjectImage(e.target.files?.[0] ?? null)} /></label><button disabled={projectAddMutation.isPending || projectTitle.trim().length < 2} onClick={async () => { let imageUrl: string | null = null; if (projectImage) { const uploaded = await uploadMedia(projectImage); imageUrl = uploaded?.url ?? null; } projectAddMutation.mutate({ title: projectTitle.trim(), description: projectDescription.trim() || null, url: projectUrl.trim() || null, imageUrl }); }} className="rounded-xl bg-[#222590] px-4 py-2 text-sm font-black text-[#FFD015] disabled:opacity-50">إضافة المشروع</button></div>}{(projectsData?.items ?? []).length === 0 ? <p className="py-8 text-center text-sm text-white/45">لا توجد مشاريع مضافة بعد</p> : <div className="grid gap-3 sm:grid-cols-2">{projectsData!.items.map(project => <article key={project.id} className={`overflow-hidden rounded-2xl border ${project.isArchived ? "border-white/10 opacity-50" : "border-[#FFD015]/15"} bg-white/5`}>{project.imageUrl && <img src={project.imageUrl} alt="" className="h-32 w-full object-cover" />}<div className="space-y-2 p-4"><h3 className="font-black text-white">{project.title}</h3>{project.description && <p className="text-xs leading-relaxed text-white/55">{project.description}</p>}{project.url && <a href={project.url} target="_blank" rel="noopener noreferrer" className="text-xs font-black text-[#FFD015]">زيارة المشروع</a>}{isOwner && <button onClick={() => projectUpdateMutation.mutate({ id: project.id, isArchived: !project.isArchived })} className="flex items-center gap-1 text-xs text-white/50 hover:text-[#FFD015]">{project.isArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}{project.isArchived ? "استعادة" : "أرشفة"}</button>}</div></article>)}</div>}</section>}

            {tab === "mentions" && !mentionsLoading && ((mentionsData?.items ?? []).length === 0 ? <div className="rounded-3xl border border-white/10 bg-[#0b0e30]/75 p-10 text-center"><AtSign className="mx-auto mb-3 h-8 w-8 text-[#FFD015]/60" /><p className="font-black text-white/70">لا توجد إشارات إليك بعد</p><p className="mt-1 text-sm text-white/45">المنشورات التي يتم ذكرك فيها ستظهر هنا</p></div> : mentionsData!.items.map(item => <PostCard key={item.post.id} item={item as PostItem} />))}
          </main>

          {/* Create Post Dialog */}
          {isOwner && (
            <CreatePostDialog 
              open={composerOpen} 
              onOpenChange={setComposerOpen} 
            />
          )}

          {/* QR Code dialog */}
          <Dialog open={qrOpen} onOpenChange={setQrOpen}>
            <DialogContent dir="rtl" className="max-w-xs rounded-3xl border-[#FFD015]/15 bg-[#0b0e30]" style={{ background: "linear-gradient(160deg,#0b0e30 0%,#101347 60%,#0b0e30 100%)" }}>
              <DialogHeader>
                <DialogTitle className="text-center font-black text-white">رمز QR للملف الشخصي</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col items-center space-y-6 py-4">
                <div 
                  ref={qrRef}
                  className="rounded-2xl bg-white p-4 shadow-2xl shadow-[#FFD015]/20"
                >
                  {/* We use a simple QR code component or an <img> from a QR API for speed, 
                      but since we want it offline-friendly and custom, we'll use a dynamic SVG if possible 
                      or a reliable public API that we can download from. 
                      Let's use a standard QR API for the image. */}
                  <img 
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(window.location.href)}&bgcolor=ffffff&color=0b0e30&margin=10`} 
                    alt="QR Code" 
                    className="h-48 w-48"
                  />
                  <div className="mt-2 text-center">
                    <p className="text-[10px] font-black text-[#0b0e30]">@{profile.username}</p>
                    <p className="text-[8px] text-[#0b0e30]/60">لمة - قناة سي بلس</p>
                  </div>
                </div>
                
                <div className="flex w-full gap-2">
                  <button
                    onClick={() => setQrOpen(false)}
                    className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-black text-white/70 transition hover:bg-white/10"
                  >
                    إغلاق
                  </button>
                  <button
                    onClick={downloadQR}
                    className="flex-1 rounded-xl bg-[#FFD015] py-2.5 text-xs font-black text-[#0b0e30] transition hover:opacity-90 active:scale-[0.97]"
                  >
                    تحميل الرمز
                  </button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </LammaLayout>
  );
}
