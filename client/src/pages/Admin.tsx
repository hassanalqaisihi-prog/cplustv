/**
 * CPlus TV - لوحة التحكم (Admin Panel)
 * - Secure login with hashed password
 * - Live stream management (start/stop)
 * - Video management with drag-and-drop reorder + edit
 * - News management with edit
 * - Breaking news ticker management
 * - In-site video playback (YouTube embed)
 */
import { lazy, Suspense, useState, useEffect, useMemo, useRef } from "react";
import { STREAM_SOURCE_LABELS, STREAM_SOURCE_TYPES, detectStream, type StreamKind } from "@shared/streamSource";
import { motion, AnimatePresence } from "framer-motion";
import {
  Youtube,
  Radio,
  Play,
  Trash2,
  Plus,
  Activity,
  XCircle,
  Link2,
  Tv,
  ArrowRight,
  LogIn,
  Lock,
  GripVertical,
  Video,
  MonitorPlay,
  Square,
  SkipForward,
  Newspaper,
  Image as ImageIcon,
  Edit3,
  AlertTriangle,
  Save,
  Settings,
  ShieldCheck,
  Users,
  Calendar,
  MessageCircle,
  Check,
  Reply,
  Pin,
  Star,
  GraduationCap,
  Send,
  Megaphone, Eye,
  BadgeCheck,
  EyeOff,
  Search,
  ShieldAlert,
  BarChart3,
  Users as UsersPlus,
  Heart,
  Camera,
  Vote,
  TrendingUp,
  Film,
  Facebook,
  Instagram,
  Music,
  History,
  Clock,
  CalendarClock,
  CheckCircle2,
  FileText,
  ListOrdered,
  LayoutTemplate,
  Bookmark,
  X,
  MessageSquareText,
  UserPlus,
  Crown,
  Key,
  ImagePlus,
  UserCog,
  Construction,
} from "lucide-react";
import { resolveReelEmbed, detectReelPlatform, reelPlatformLabel } from "@shared/reels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ReelPlayer } from "@/components/ReelPlayer";
import { ReelPlatformBadge } from "@/components/ReelPlatformBadge";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from "@hello-pangea/dnd";

const MonthlyAnalyticsPanel = lazy(() => import("@/components/MonthlyAnalyticsPanel"));

// Types (server-backed, numeric DB ids)
interface AdminLiveStream {
  youtubeUrl: string;
  videoId: string;
  isLive: boolean;
  title: string;
}

interface AdminStreamPlaylistItem {
  id: number;
  youtubeUrl: string;
  youtubeId: string;
  title: string;
  sourceType: StreamKind;
  sortOrder: number;
}

interface AdminStreamLinkCheckResult {
  ok: boolean;
  sourceType: StreamKind;
  status: number | null;
  contentType: string | null;
  responseTimeMs: number;
  finalUrl: string | null;
  message: string;
  hls: {
    isManifest: boolean;
    variantCount: number;
    qualities: string[];
    playlistType: "live" | "event" | "vod" | "unknown";
  } | null;
}

interface AdminStreamReport {
  id: number;
  streamItemId: number | null;
  streamTitle: string | null;
  sourceType: StreamKind;
  issueType: "buffering" | "no_video" | "audio" | "quality" | "offline" | "other";
  details: string | null;
  status: "new" | "reviewing" | "resolved" | "dismissed";
  createdAt: string | Date;
}

interface AdminVideo {
  id: string; // stringified numeric id
  youtubeUrl: string;
  videoId: string;
  title: string;
  description: string;
  category: string;
  createdAt: string;
}

interface AdminReel {
  id: string; // stringified numeric id
  url: string;
  title: string;
  description: string;
  platform: string;
  clickCount: number;
  createdAt: string;
}

interface AdminNews {
  id: string; // stringified numeric id
  title: string;
  description: string;
  imageUrl: string;
  fullContent: string;
  category: string;
  contentType: "خبر" | "عاجل" | "تحديث" | "تقرير" | "مقابلة";
  isInfographic: boolean;
  mediaItemsText: string;
  infographicLead: string;
  infographicFactsText: string;
  scheduledPublishAt?: string | null;
  createdAt: string;
}

interface AdminActivity {
  id: string;
  actor: string | null;
  action: string;
  targetType: string | null;
  targetId: number | null;
  summary: string | null;
  createdAt: string;
}

type EditorialMediaItem = { url: string; caption?: string };
type EditorialFact = { label: string; value: string };

function readEditorialJson<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function formatMediaItems(items: EditorialMediaItem[]) {
  return items.map((item) => `${item.url}${item.caption ? ` | ${item.caption}` : ""}`).join("\n");
}

function formatFacts(items: EditorialFact[]) {
  return items.map((item) => `${item.label} | ${item.value}`).join("\n");
}

function parseMediaItems(value: string): EditorialMediaItem[] | null {
  const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length > 12) return null;
  const items: EditorialMediaItem[] = [];
  for (const line of lines) {
    const [urlPart, ...captionParts] = line.split("|");
    const url = urlPart.trim();
    try {
      new URL(url);
    } catch {
      return null;
    }
    const caption = captionParts.join("|").trim();
    items.push(caption ? { url, caption } : { url });
  }
  return items;
}

function parseInfographicFacts(value: string): EditorialFact[] | null {
  const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length > 8) return null;
  const facts: EditorialFact[] = [];
  for (const line of lines) {
    const [labelPart, ...valueParts] = line.split("|");
    const label = labelPart.trim();
    const factValue = valueParts.join("|").trim();
    if (!label || !factValue || label.length > 64 || factValue.length > 160) return null;
    facts.push({ label, value: factValue });
  }
  return facts;
}

interface BreakingNewsItem {
  id: string;
  text: string;
  imageUrl?: string;
  newsUrl?: string;
  isActive: "yes" | "no";
}

interface AdminProgram {
  id: string; // stringified numeric id
  title: string;
  description: string;
  imageUrl: string;
  recommendedEpisodeId: number | null;
  createdAt: string;
}

interface AdminEpisode {
  id: string; // stringified numeric id
  programId: string;
  seasonId: number | null;
  youtubeUrl: string;
  youtubeId: string;
  title: string;
  description: string;
  viewCount: number;
  broadcastDay: string | null; // Arabic weekday e.g. "الاثنين" or null
  broadcastTime: string | null; // "HH:mm" or null
  createdAt: string;
}

interface AdminProgramSeason {
  id: number;
  programId: number;
  title: string;
  sortOrder: number;
}

interface AdminCourse {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  recommendedLessonId: number | null;
  createdAt: string;
}

interface AdminLesson {
  id: string;
  courseId: string;
  youtubeUrl: string;
  youtubeId: string;
  title: string;
  viewCount: number;
  createdAt: string;
}

interface AdminSubmission {
  id: string;
  authorName: string | null;
  contactInfo: string | null;
  body: string;
  fileName: string | null;
  fileUrl: string | null;
  telegramSent: number;
  createdAt: string;
}

interface AdminAd {
  id: string;
  title: string;
  positionKey: "top" | "mid" | "bottom";
  imageUrl: string | null;
  linkUrl: string | null;
  adSenseCode: string | null;
  isActive: number;
  createdAt: string;
}

// Activity log helpers
const ACTIVITY_LABELS: Record<string, string> = {
  create: "إضافة",
  update: "تعديل",
  delete: "حذف",
  reorder: "ترتيب",
  publish: "نشر تلقائي",
  login: "تسجيل دخول",
  settings: "إعدادات",
  stream: "بث",
};

  const STREAM_ISSUE_LABELS: Record<string, string> = {
    buffering: "تقطّع أو توقف مؤقت",
    no_video: "لا توجد صورة",
    audio: "مشكلة في الصوت",
    quality: "مشكلة في الجودة",
    offline: "البث غير متاح",
    other: "مشكلة أخرى",
  };
  const STREAM_REPORT_STATUS_LABELS: Record<string, string> = {
    new: "جديد",
    reviewing: "قيد المراجعة",
    resolved: "تم الحل",
    dismissed: "مستبعد",
  };

  const TARGET_LABELS: Record<string, string> = {
  news: "خبر",
  video: "فيديو",
  reel: "ريلز",
  stream: "بث مباشر",
  breaking: "خبر عاجل",
  program: "برنامج",
  setting: "إعداد",
};

/** Convert a local datetime-local input value (user's device, assumed Baghdad UTC+3) to a UTC ms timestamp. */
function baghdadLocalToUtcMs(localISO: string): number | null {
  const d = new Date(localISO);
  if (Number.isNaN(d.getTime())) return null;
  return d.getTime() - 3 * 3600_000;
}

function formatBaghdadTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString("ar-IQ", { timeZone: "Asia/Baghdad", dateStyle: "short", timeStyle: "short" });
  } catch {
    return null;
  }
}

/** Format remaining time until a scheduled ISO timestamp in Arabic (e.g. «ساعتان و 15 دقيقة»). */
function formatTimeUntil(iso: string | null | undefined): string {
  if (!iso) return "غير محدد";
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return "غير محدد";
  let diff = target - Date.now();
  if (diff <= 0) return "يُنشر الآن";
  const hours = Math.floor(diff / 3600_000);
  diff -= hours * 3600_000;
  const minutes = Math.floor(diff / 60_000);
  const days = Math.floor(hours / 24);
  const h = hours % 24;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} يوم`);
  if (h > 0) parts.push(`${h} ${h === 1 ? "ساعة" : "ساعات"}`);
  if (h === 0 && days === 0) parts.push(`${minutes} دقيقة`);
  return parts.join(" و ") + " تقريبًا";
}

function activityLabel(a: { action: string; targetType: string | null; summary: string | null; actor: string | null }): string {
  const act = ACTIVITY_LABELS[a.action] ?? a.action;
  const target = a.targetType ? (TARGET_LABELS[a.targetType] ?? a.targetType) : "";
  const by = a.actor ? ` (${a.actor})` : "";
  if (a.summary) return `${a.summary}${by}`;
  return `${act}${target ? ` ${target}` : ""}${by}`;
}

// Templates: quick-fill for news creation
const NEWS_TEMPLATES: { label: string; contentType: AdminNews["contentType"]; isInfographic: boolean; description: string; mediaItemsText: string; infographicLead: string; infographicFactsText: string }[] = [
  { label: "عاجل", contentType: "عاجل", isInfographic: false, description: "خبر عاجل", mediaItemsText: "", infographicLead: "", infographicFactsText: "" },
  { label: "تقرير", contentType: "تقرير", isInfographic: false, description: "", mediaItemsText: "", infographicLead: "", infographicFactsText: "" },
  { label: "مقابلة", contentType: "مقابلة", isInfographic: false, description: "", mediaItemsText: "", infographicLead: "", infographicFactsText: "" },
  { label: "إنفوجرافيك", contentType: "تقرير", isInfographic: true, description: "", mediaItemsText: "", infographicLead: "", infographicFactsText: "" },
];

// Helper: extract video ID from YouTube URL
function extractVideoId(url: string): string {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return "";
}

export default function Admin() {
  const utils = trpc.useUtils();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [activeTab, setActiveTab] = useState<"live" | "reports" | "videos" | "reels" | "news" | "breaking" | "programs" | "academy" | "subs" | "ads" | "settings" | "stats" | "activity" | "lamma">("live");

  // Programs state
  const [programs, setPrograms] = useState<AdminProgram[]>([]);
  const [episodesByProgram, setEpisodesByProgram] = useState<Record<string, AdminEpisode[]>>({});
  const [seasonsByProgram, setSeasonsByProgram] = useState<Record<string, AdminProgramSeason[]>>({});
  const [newProgramTitle, setNewProgramTitle] = useState("");
  const [newProgramDescription, setNewProgramDescription] = useState("");
  const [newProgramImageUrl, setNewProgramImageUrl] = useState("");
  const [editingProgram, setEditingProgram] = useState<AdminProgram | null>(null);
  const [selectedProgram, setSelectedProgram] = useState<AdminProgram | null>(null);
  const [newEpisodeUrl, setNewEpisodeUrl] = useState("");
  const [newEpisodeTitle, setNewEpisodeTitle] = useState("");
  const [newEpisodeDescription, setNewEpisodeDescription] = useState("");
  const [newEpisodeBroadcastDay, setNewEpisodeBroadcastDay] = useState<string>("none"); // "none" | day enum
  const [newEpisodeBroadcastTime, setNewEpisodeBroadcastTime] = useState<string>("");
  const [newEpisodeSeasonId, setNewEpisodeSeasonId] = useState<string>("none");
  const [newSeasonTitle, setNewSeasonTitle] = useState("");
  const [playingEpisode, setPlayingEpisode] = useState<AdminEpisode | null>(null);

  // Live stream state
  const [liveUrl, setLiveUrl] = useState("");
  const [liveTitle, setLiveTitle] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [nextStreamAt, setNextStreamAt] = useState("");
  const [currentLive, setCurrentLive] = useState<AdminLiveStream | null>(null);
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [playlistTitle, setPlaylistTitle] = useState("");
  const [playlistSourceType, setPlaylistSourceType] = useState<StreamKind>("youtube");
  const [editingPlaylistId, setEditingPlaylistId] = useState<number | null>(null);
  const [playlistValidation, setPlaylistValidation] = useState<AdminStreamLinkCheckResult | null>(null);
  const [playlistCheckKey, setPlaylistCheckKey] = useState<string | null>(null);
  const playlistValidationRequestRef = useRef(0);

  // Videos state
  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [newVideoUrl, setNewVideoUrl] = useState("");
  const [newVideoTitle, setNewVideoTitle] = useState("");
  const [newVideoDescription, setNewVideoDescription] = useState("");
  const [newVideoCategory, setNewVideoCategory] = useState("");
  const [editingVideo, setEditingVideo] = useState<AdminVideo | null>(null);

  // Global search state (news + programs + reels)
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const globalSearchQueryDebounced = useMemo(() => {
    if (!globalSearchQuery.trim()) return "";
    let timer: ReturnType<typeof setTimeout>;
    return globalSearchQuery.trim();
  }, [globalSearchQuery]);
  const globalSearch = trpc.admin.globalSearch.useQuery(
    { query: globalSearchQueryDebounced },
    { enabled: globalSearchQueryDebounced.length >= 2 },
  );
  const goToSearchResult = (item: { type: "news" | "program" | "reel"; id: number }) => {
    setGlobalSearchOpen(false);
    setGlobalSearchQuery("");
    if (item.type === "news") {
      setActiveTab("news");
      const target = news.find((n) => Number(n.id) === item.id);
      if (target) handleStartEditNews(target);
    } else if (item.type === "program") {
      setActiveTab("programs");
      const target = programs.find((p) => Number(p.id) === item.id);
      if (target) handleStartEditProgram(target);
    } else {
      setActiveTab("reels");
      const target = reels.find((r) => Number(r.id) === item.id);
      if (target) handleStartEditReel(target);
    }
  };

  // Reels state
  const [reels, setReels] = useState<AdminReel[]>([]);
  const [newReelUrl, setNewReelUrl] = useState("");
  const [newReelTitle, setNewReelTitle] = useState("");
  const [newReelDescription, setNewReelDescription] = useState("");
  const [editingReel, setEditingReel] = useState<AdminReel | null>(null);
  const [playingReel, setPlayingReel] = useState<AdminReel | null>(null);

  // Custom news templates state
  const customTemplatesQuery = trpc.admin.newsTemplates.list.useQuery();
  const customTemplates = customTemplatesQuery.data ?? [];
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const adminTemplatesCreate = trpc.admin.newsTemplates.create.useMutation({
    onSuccess: () => {
      utils.admin.newsTemplates.list.invalidate();
      setSaveTemplateOpen(false);
      setSaveTemplateName("");
    },
  });
  const adminTemplatesRemove = trpc.admin.newsTemplates.remove.useMutation({
    onSuccess: () => utils.admin.newsTemplates.list.invalidate(),
  });

  // News state
  const [news, setNews] = useState<AdminNews[]>([]);
  const [newNewsTitle, setNewNewsTitle] = useState("");
  const [newNewsDescription, setNewNewsDescription] = useState("");
  const [newNewsImageUrl, setNewNewsImageUrl] = useState("");
  const [newNewsCategory, setNewNewsCategory] = useState("");
  const [newNewsFullContent, setNewNewsFullContent] = useState("");
  const [newNewsContentType, setNewNewsContentType] = useState<AdminNews["contentType"]>("خبر");
  const [newNewsInfographic, setNewNewsInfographic] = useState(false);
  const [newNewsMediaItemsText, setNewNewsMediaItemsText] = useState("");
  const [newNewsInfographicLead, setNewNewsInfographicLead] = useState("");
  const [newNewsInfographicFactsText, setNewNewsInfographicFactsText] = useState("");
  const [newNewsScheduledAt, setNewNewsScheduledAt] = useState<string | null>(null);
  // News poll state (in-article polls management)
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", "", ""]);
  const [lastCreatedNewsId, setLastCreatedNewsId] = useState<number | null>(null);

  const [editingNews, setEditingNews] = useState<AdminNews | null>(null);
  const newsPollsQuery = trpc.admin.newsPolls.list.useQuery(
    { newsId: Number(editingNews ? editingNews.id : lastCreatedNewsId) },
    { enabled: !!editingNews?.id || !!lastCreatedNewsId, refetchOnWindowFocus: false },
  );
  const existingPolls = newsPollsQuery.data ?? [];
  const existingPoll = existingPolls.find((p) => !!p.isActive);
  const upsertPollMut = trpc.admin.newsPolls.upsert.useMutation({
    onSuccess: () => {
      const nid = Number(editingNews ? editingNews.id : lastCreatedNewsId);
      utils.admin.newsPolls.list.invalidate({ newsId: nid });
    },
  });

  // Fill the news form from a custom template (all available fields)
  const fillFromCustomTemplate = (t: { name: string; title: string; description: string | null; imageUrl: string | null; category: string | null; contentType: AdminNews["contentType"]; isInfographic: boolean; infographicLead: string | null; infographicFactsJson: string | null }) => {
    setEditingNews(null);
    setNewNewsTitle(t.title);
    if (t.description != null) setNewNewsDescription(t.description);
    if (t.imageUrl != null) setNewNewsImageUrl(t.imageUrl);
    setNewNewsCategory(t.category ?? "أخبار");
    setNewNewsContentType(t.contentType);
    setNewNewsInfographic(t.isInfographic);
    if (t.infographicLead != null) setNewNewsInfographicLead(t.infographicLead);
    if (t.infographicFactsJson != null) setNewNewsInfographicFactsText(t.infographicFactsJson);
    setNewNewsScheduledAt(null);
    toast.success(`تم تعبئة الحقول من قالب «${t.name}»`);
  };

  // Breaking news state (server-first: derived directly from server data, no local race state)
  const [newBreakingText, setNewBreakingText] = useState("");
  const [newBreakingImageUrl, setNewBreakingImageUrl] = useState("");
  const SITE_URL = typeof window !== "undefined" ? window.location.origin : "";
  const [editingBreaking, setEditingBreaking] = useState<BreakingNewsItem | null>(null);

  // Categories management state
  // Categories management state
  // Academy state
  const [academyData, setAcademyData] = useState<AdminCourse[]>([]);
  const [lessonsByCourse, setLessonsByCourse] = useState<Record<string, AdminLesson[]>>({});
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [newCourseDescription, setNewCourseDescription] = useState("");
  const [newCourseImageUrl, setNewCourseImageUrl] = useState("");
  const [editingCourse, setEditingCourse] = useState<AdminCourse | null>(null);
  const [newLessonUrl, setNewLessonUrl] = useState<string | null>(null);
  const [tempLessonUrl, setTempLessonUrl] = useState("");
  const [newLessonTitle, setNewLessonTitle] = useState<string | null>(null);
  const [tempLessonTitle, setTempLessonTitle] = useState("");
  // Submissions state
  const [submissionsData, setSubmissionsData] = useState<AdminSubmission[]>([]);
  // Ads state
  const [adsData, setAdsData] = useState<AdminAd[]>([]);
  const [newAdTitle, setNewAdTitle] = useState("");
  const [newAdPosition, setNewAdPosition] = useState<"top" | "mid" | "bottom">("top");
  const [newAdImageUrl, setNewAdImageUrl] = useState("");
  const [newAdLinkUrl, setNewAdLinkUrl] = useState("");
  const [newAdSenseCode, setNewAdSenseCode] = useState("");
  const [newAdActive, setNewAdActive] = useState(1);
  const [editingAd, setEditingAd] = useState<AdminAd | null>(null);
  const [managedCategories, setManagedCategories] = useState<string[]>([]);

  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const newsCategories = ["سياسة", "أمن", "اقتصاد", "رياضة", "ثقافة", "منوعات"];

  // Password change state
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  // Username change state
  const { data: adminUsernameData } = trpc.admin.password.username.get.useQuery(undefined, { refetchInterval: 30000 });
  const currentAdminUsername = adminUsernameData?.username ?? "";
  const [newUsername, setNewUsername] = useState("");
  const [usernamePw, setUsernamePw] = useState("");
  const [confirmUsernamePw, setConfirmUsernamePw] = useState("");
  const usernameChange = trpc.admin.password.username.change.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        toast.success(`تم تغيير اسم المستخدم إلى "${res.username}" بنجاح!`);
        setNewUsername("");
        setUsernamePw("");
        setConfirmUsernamePw("");
      } else {
        toast.error(res.error ?? "حدث خطأ في تغيير اسم المستخدم");
      }
    },
    onError: () => toast.error("حدث خطأ في تغيير اسم المستخدم"),
  });
  const handleUsernameChange = () => {
    if (!newUsername.trim() || !usernamePw || usernamePw !== confirmUsernamePw) {
      toast.error("يرجى إدخال اسم المستخدم الجديد وتأكيد كلمة المرور في الخانتين");
      return;
    }
    usernameChange.mutate({ currentPassword: usernamePw, newUsername: newUsername.trim() });
  };

  // Selected video for playback
  const [playingVideo, setPlayingVideo] = useState<AdminVideo | null>(null);

  // Comments moderation
  const { data: serverComments } = trpc.admin.comments.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 20000 });
  const { data: visitorsOverview } = trpc.admin.visitors.overview.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 60000 });
  const { data: programStatsData } = trpc.admin.programStats.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 60000 });
  const commentRemove = trpc.admin.comments.remove.useMutation({
    onSuccess: () => utils.admin.comments.invalidate(),
    onError: () => toast.error("حدث خطأ في الحذف، حاول مرة أخرى"),
  });
  const commentModerate = trpc.admin.comments.moderate.useMutation({
    onSuccess: () => utils.admin.comments.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");

  // ---- Server-backed data (loaded after login) ----
  const { data: serverVideos, isLoading: videosLoading } = trpc.admin.videos.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const { data: serverNews, isLoading: newsLoading } = trpc.admin.news.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const newsUploadImage = trpc.admin.news.uploadImage.useMutation({
    onSuccess: (res) => {
      if (editingNews) {
        setEditingNews({ ...editingNews, imageUrl: res.url });
      } else {
        setNewNewsImageUrl(res.url);
      }
      toast.success("تم رفع الصورة بنجاح!");
    },
    onError: () => toast.error("فشل رفع الصورة — تأكد من حجم الصورة (الحد الأقصى 4 ميغابايت)"),
  });
  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("يرجى اختيار ملف صورة");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("حجم الصورة يتجاوز 4 ميغابايت");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      newsUploadImage.mutate({ base64: result, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };
  const { data: serverBreaking, isLoading: breakingLoading } = trpc.admin.breakingNews.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const { data: serverSettings } = trpc.admin.settings.get.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  // Welcome popup customization state (server-first: read from cplus_welcome_settings)
  const welcomeSettingsRaw = (serverSettings ?? {})["cplus_welcome_settings"];
  const welcomeSettingsParsed = useMemo(() => {
    try {
      return welcomeSettingsRaw ? (JSON.parse(welcomeSettingsRaw) as { enabled?: boolean; title?: string; body?: string }) : null;
    } catch {
      return null;
    }
  }, [welcomeSettingsRaw]);
  const [welcomeEnabled, setWelcomeEnabled] = useState(true);
  const [welcomeTitle, setWelcomeTitle] = useState("");
  const [welcomeBody, setWelcomeBody] = useState("");
  const [welcomeFormLoaded, setWelcomeFormLoaded] = useState(false);
  useEffect(() => {
    if (welcomeFormLoaded) return;
    if (!serverSettings) return;
    setWelcomeEnabled(welcomeSettingsParsed?.enabled !== false);
    setWelcomeTitle(welcomeSettingsParsed?.title ?? "");
    setWelcomeBody(welcomeSettingsParsed?.body ?? "");
    setWelcomeFormLoaded(true);
  }, [serverSettings, welcomeSettingsParsed, welcomeFormLoaded]);
  const welcomeSave = trpc.admin.settings.set.useMutation({
    onSuccess: () => {
      utils.admin.settings.invalidate();
      utils.content.settings.invalidate();
      toast.success("تم حفظ إعدادات نافذة الترحيب بنجاح");
    },
    onError: () => toast.error("حدث خطأ في حفظ إعدادات نافذة الترحيب"),
  });
  const handleSaveWelcome = () => {
    const payload = {
      enabled: welcomeEnabled,
      title: welcomeTitle.trim(),
      body: welcomeBody.trim(),
    };
    welcomeSave.mutate({ key: "cplus_welcome_settings", value: JSON.stringify(payload) });
  };
  const { data: serverStreamPlaylist } = trpc.admin.streamPlaylist.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const resetPlaylistValidation = () => {
    playlistValidationRequestRef.current += 1;
    setPlaylistValidation(null);
    setPlaylistCheckKey(null);
  };
  const currentPlaylistCheckKey = `${playlistSourceType}:${playlistUrl.trim()}`;
  const playlistLinkValidated = Boolean(playlistValidation?.ok && playlistCheckKey === currentPlaylistCheckKey);
  const streamPlaylistCheck = trpc.admin.streamPlaylist.checkSource.useMutation();
  const { data: playlistActiveData } = trpc.content.streamPlaylistActive.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 10000,
  });
  const { data: serverPlaylistIndex } = trpc.content.streamPlaylistIndex.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 10000,
  });
  const streamPlaylistAdvanceIndex = trpc.admin.streamPlaylist.advanceIndex.useMutation({
    onSuccess: () => {
      utils.content.streamPlaylistIndex.invalidate();
      utils.content.streamPlaylist.invalidate();
      utils.admin.streamPlaylist.invalidate();
      toast.success("تم الانتقال إلى البث التالي في القائمة");
    },
    onError: (error) => toast.error(error.message || "تعذّر الانتقال إلى البث التالي"),
  });
  const streamPlaylistSetActive = trpc.admin.streamPlaylist.setActive.useMutation({
    onSuccess: (_result, input) => {
      utils.content.streamPlaylistActive.invalidate();
      utils.content.streamPlaylist.invalidate();
      utils.admin.streamPlaylist.invalidate();
      toast.success(input.active ? "تم تشغيل قائمة البث المتتابعة" : "تم إيقاف قائمة البث المتتابعة");
    },
    onError: (error) => toast.error(error.message || "تعذّر تغيير حالة القائمة"),
  });
  const playlistActive = playlistActiveData ?? false;
  const streamPlaylistCreate = trpc.admin.streamPlaylist.create.useMutation({
    onSuccess: () => {
      utils.admin.streamPlaylist.invalidate();
      utils.content.streamPlaylist.invalidate();
      setPlaylistUrl("");
      setPlaylistTitle("");
      setPlaylistSourceType("youtube");
      setEditingPlaylistId(null);
      resetPlaylistValidation();
      toast.success("تمت إضافة البث إلى القائمة المتتابعة");
    },
    onError: (error) => toast.error(error.message || "تعذّرت إضافة البث"),
  });
  const streamPlaylistUpdate = trpc.admin.streamPlaylist.update.useMutation({
    onSuccess: () => {
      utils.admin.streamPlaylist.invalidate();
      utils.content.streamPlaylist.invalidate();
      setPlaylistUrl("");
      setPlaylistTitle("");
      setPlaylistSourceType("youtube");
      setEditingPlaylistId(null);
      resetPlaylistValidation();
      toast.success("تم تحديث عنصر البث");
    },
    onError: (error) => toast.error(error.message || "تعذّر تحديث البث"),
  });
  const streamPlaylistRemove = trpc.admin.streamPlaylist.delete.useMutation({
    onSuccess: () => {
      utils.admin.streamPlaylist.invalidate();
      utils.content.streamPlaylist.invalidate();
      toast.success("تم حذف عنصر البث");
    },
    onError: (error) => toast.error(error.message || "تعذّر حذف البث"),
  });
  const streamPlaylistReorderByViews = trpc.admin.streamPlaylist.reorderByViews.useMutation({
    onSuccess: (result) => {
      utils.admin.streamPlaylist.invalidate();
      utils.content.streamPlaylist.invalidate();
      toast.success(`تم ترتيب القائمة حسب المشاهدات (${result.reordered ?? (serverStreamPlaylist?.length ?? 0)} عنصر)`);
    },
    onError: (error) => toast.error(error.message || "تعذّر ترتيب القائمة حسب المشاهدات"),
  });
  const streamPlaylistReorder = trpc.admin.streamPlaylist.reorder.useMutation({
    onSuccess: () => {
      utils.admin.streamPlaylist.invalidate();
      utils.content.streamPlaylist.invalidate();
    },
    onError: (error) => toast.error(error.message || "تعذّر ترتيب القائمة"),
  });
  const { data: serverStreamReports, isLoading: streamReportsLoading } = trpc.admin.streamReports.list.useQuery(undefined, {
    enabled: isAuthenticated && activeTab === "reports",
    refetchInterval: 15000,
  });
  const streamReportUpdateStatus = trpc.admin.streamReports.updateStatus.useMutation({
    onSuccess: () => {
      utils.admin.streamReports.invalidate();
      toast.success("تم تحديث حالة البلاغ");
    },
    onError: (error) => toast.error(error.message || "تعذّر تحديث حالة البلاغ"),
  });
  const { data: operationsOverview } = trpc.admin.operations.overview.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 30000,
  });
  const { data: conversionMetrics } = trpc.admin.operations.conversions.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 60000,
  });

  // ---- Programs & Episodes (server-backed) ----
  const { data: serverPrograms, isLoading: programsLoading } = trpc.admin.programs.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const programCreate = trpc.admin.programs.create.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const programUpdate = trpc.admin.programs.update.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const programRemove = trpc.admin.programs.remove.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const programReorder = trpc.admin.programs.reorder.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const programUploadImage = trpc.admin.programs.uploadImage.useMutation({
    onSuccess: (res) => {
      if (editingProgram) {
        setEditingProgram({ ...editingProgram, imageUrl: res.url });
      } else {
        setNewProgramImageUrl(res.url);
      }
      toast.success("تم رفع الصورة بنجاح!");
    },
    onError: () => toast.error("فشل رفع الصورة — تأكد من حجم الصورة (الحد الأقصى 4 ميغابايت)"),
  });
  const episodeCreate = trpc.admin.episodes.create.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const episodeUpdate = trpc.admin.episodes.update.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const episodeRemove = trpc.admin.episodes.remove.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const episodeReorder = trpc.admin.episodes.reorder.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const programRecommend = trpc.admin.programs.recommend.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const programSeasonCreate = trpc.admin.programs.seasons.create.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: (error) => toast.error(error.message || "تعذر إضافة الموسم"),
  });
  const programSeasonRemove = trpc.admin.programs.seasons.remove.useMutation({
    onSuccess: () => utils.admin.programs.invalidate(),
    onError: (error) => toast.error(error.message || "تعذر حذف الموسم"),
  });

  // ============ Academy (Content Creator Academy) ============
  const { data: serverAcademy, isLoading: academyLoading } = trpc.academy.useQuery(undefined, { enabled: isAuthenticated });
  const academyCreate = trpc.admin.academy.createCourse.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const academyUpdate = trpc.admin.academy.updateCourse.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const academyRemove = trpc.admin.academy.removeCourse.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const academyReorder = trpc.admin.academy.reorderCourses.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const academyRecommend = trpc.admin.academy.recommendLesson.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const academyUploadImage = trpc.admin.academy.uploadImage.useMutation({
    onSuccess: (res) => {
      if (editingCourse) {
        setEditingCourse({ ...editingCourse, imageUrl: res.url });
      } else {
        setNewCourseImageUrl(res.url);
      }
      toast.success("تم رفع الصورة بنجاح!");
    },
    onError: () => toast.error("فشل رفع الصورة — تأكد من حجم الصورة (الحد الأقصى 4 ميغابايت)"),
  });
  const { data: academyStatsData } = trpc.academyStats.useQuery(undefined, { enabled: isAuthenticated });
  const lessonReorder = trpc.admin.lessons.reorder.useMutation({
    onSuccess: () => toast.success("تم حفظ ترتيب الدروس"),
    onError: (e) => toast.error(e.message),
  });
  const lessonCreate = trpc.admin.lessons.create.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const lessonUpdate = trpc.admin.lessons.update.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const lessonRemove = trpc.admin.lessons.remove.useMutation({
    onSuccess: () => utils.admin.academy.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });

  // ============ Visitor submissions ============
  const { data: serverSubmissions, isLoading: submissionsLoading } = trpc.admin.submissions.list.useQuery(undefined, { enabled: isAuthenticated });
  const subMarkSent = trpc.admin.submissions.markTelegramSent.useMutation({
    onSuccess: () => utils.admin.submissions.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const subRemove = trpc.admin.submissions.remove.useMutation({
    onSuccess: () => utils.admin.submissions.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });

  // ============ Ads management ============
  const { data: serverAds, isLoading: adsLoading } = trpc.admin.ads.list.useQuery(undefined, { enabled: isAuthenticated });
  const adUploadImage = trpc.admin.academy.uploadImage.useMutation({
    onSuccess: (res) => {
      if (editingAd) setEditingAd({ ...editingAd, imageUrl: res.url });
      else setNewAdImageUrl(res.url);
    },
    onError: () => toast.error("فشل رفع صورة الإعلان"),
  });
  const adsSave = trpc.admin.ads.save.useMutation({
    onSuccess: () => utils.admin.ads.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const adsRemove = trpc.admin.ads.remove.useMutation({
    onSuccess: () => utils.admin.ads.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });

  // ============ News comments moderation ============
  const newsCommentRemove = trpc.admin.newsComments.remove.useMutation({
    onSuccess: () => utils.admin.newsComments.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  // ============ Academy handlers ============
  useEffect(() => {
    if (!serverAcademy) return;
    setAcademyData(serverAcademy.map((c) => ({
      id: String(c.id),
      title: c.name ?? "",
      description: c.description ?? "",
      imageUrl: c.imageUrl ?? "",
      recommendedLessonId: c.recommendedLessonId ?? null,
      createdAt: new Date(c.createdAt).toISOString(),
    })));
    const mapped: Record<string, AdminLesson[]> = {};
    serverAcademy.forEach((c) => {
      mapped[String(c.id)] = (c.lessons ?? []).map((l) => ({
        id: String(l.id),
        courseId: String(l.courseId),
        youtubeUrl: l.youtubeUrl,
        youtubeId: l.youtubeId,
        title: l.title,
        viewCount: Number(l.views ?? 0),
        createdAt: new Date(l.createdAt).toISOString(),
      }));
    });
    setLessonsByCourse(mapped);
  }, [serverAcademy]);

  const handleCourseImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("يرجى اختيار ملف صورة"); return; }
    if (file.size > 4 * 1024 * 1024) { toast.error("حجم الصورة يتجاوز 4 ميغابايت"); return; }
    const reader = new FileReader();
    reader.onload = () =>
      academyUploadImage.mutate(
        { base64: reader.result as string, mimeType: file.type },
        { onSuccess: (res) => { if (editingCourse) setEditingCourse({ ...editingCourse, imageUrl: res.url }); else setNewCourseImageUrl(res.url); }, onError: () => toast.error("فشل رفع صورة الكورس") },
      );
    reader.readAsDataURL(file);
  };

  const handleAddCourse = () => {
    if (!newCourseTitle.trim()) { toast.error("يرجى إدخال عنوان الدورة"); return; }
    academyCreate.mutate(
      { name: newCourseTitle.trim(), description: newCourseDescription.trim() || undefined, imageUrl: newCourseImageUrl.trim() || undefined },
      { onSuccess: () => { setNewCourseTitle(""); setNewCourseDescription(""); setNewCourseImageUrl(""); toast.success("تمت إضافة الدورة بنجاح!"); } },
    );
  };
  const handleStartEditCourse = (course: AdminCourse) => setEditingCourse({ ...course });
  const handleCancelEditCourse = () => setEditingCourse(null);
  const handleSaveEditCourse = () => {
    if (!editingCourse || !editingCourse.title.trim()) return;
    academyUpdate.mutate(
      { id: Number(editingCourse.id), name: editingCourse.title.trim(), description: editingCourse.description.trim() || undefined, imageUrl: editingCourse.imageUrl.trim() || undefined },
      { onSuccess: () => { setEditingCourse(null); toast.success("تم حفظ التعديلات!"); } },
    );
  };
  const handleToggleRecommendedLesson = (courseId: string, lessonId: string) => {
    const course = academyData.find((c) => c.id === courseId);
    if (!course) return;
    const newId = course.recommendedLessonId === Number(lessonId) ? null : Number(lessonId);
    academyRecommend.mutate({ courseId: Number(courseId), lessonId: newId });
  };
  const handleAddLesson = (courseId: string) => {
    const url = tempLessonUrl.trim();
    const title = tempLessonTitle.trim();
    if (!url) { toast.error("يرجى إدخال رابط الفيديو"); return; }
    if (!title) { toast.error("يرجى إدخال عنوان الدرس"); return; }
    const videoId = extractVideoId(url);
    if (!videoId) { toast.error("رابط يوتيوب غير صالح"); return; }
    lessonCreate.mutate(
      { courseId: Number(courseId), youtubeUrl: url, youtubeId: videoId, title, description: undefined },
      { onSuccess: () => { setTempLessonUrl(""); setTempLessonTitle(""); toast.success("تمت إضافة الدرس بنجاح!"); } },
    );
  };

  // ============ Submissions handlers ============
  useEffect(() => {
    if (!serverSubmissions) return;
    setSubmissionsData(serverSubmissions.map((s) => ({ id: String(s.id), authorName: s.authorName, body: s.body, contactInfo: s.contactInfo, fileName: s.fileName, fileUrl: s.fileUrl, telegramSent: Number(s.telegramSent ?? 0), createdAt: new Date(s.createdAt).toISOString() })));

  }, [serverSubmissions]);
  const handleMarkSubSent = (id: string) => subMarkSent.mutate({ id: Number(id) });
  const handleRemoveSub = (id: string) => {
    if (!confirm("هل تريد حذف هذه المشاركة؟")) return;
    subRemove.mutate({ id: Number(id) });
  };

  // ============ Ads handlers ============
  useEffect(() => {
    if (!serverAds) return;
    setAdsData(serverAds.map((a) => ({ id: String(a.id), title: a.title, positionKey: a.positionKey as "top" | "mid" | "bottom", linkUrl: a.linkUrl ?? "", imageUrl: a.imageUrl ?? "", adSenseCode: a.adSenseCode ?? "", isActive: Number(a.isActive ?? 0), createdAt: new Date(a.createdAt).toISOString() })));
  }, [serverAds]);
  const handleAddAd = () => {
    if (!newAdTitle.trim()) { toast.error("يرجى إدخال عنوان الإعلان"); return; }
    if (!newAdImageUrl.trim() && !newAdSenseCode.trim()) { toast.error("يرجى إدخال رابط صورة الإعلان أو كود AdSense"); return; }
    adsSave.mutate(
      {
        title: newAdTitle.trim(), positionKey: newAdPosition,
        imageUrl: newAdImageUrl.trim() || undefined, linkUrl: newAdLinkUrl.trim() || undefined,
        adSenseCode: newAdSenseCode.trim() || undefined, isActive: newAdActive as 0 | 1,
      },
      { onSuccess: () => { setNewAdTitle(""); setNewAdImageUrl(""); setNewAdLinkUrl(""); setNewAdSenseCode(""); setNewAdActive(1); toast.success("تمت إضافة الإعلان بنجاح!"); } },
    );
  };
  const handleStartEditAd = (ad: AdminAd) => {
    setEditingAd({ ...ad });
    setNewAdTitle(ad.title); setNewAdPosition(ad.positionKey); setNewAdImageUrl(ad.imageUrl ?? "");
    setNewAdLinkUrl(ad.linkUrl ?? ""); setNewAdSenseCode(ad.adSenseCode ?? ""); setNewAdActive(ad.isActive);
  };
  const handleSaveEditAd = () => {
    if (!editingAd || !newAdTitle.trim()) return;
    adsSave.mutate(
      {
        id: Number(editingAd.id), title: newAdTitle.trim(), positionKey: newAdPosition,
        imageUrl: newAdImageUrl.trim() || undefined, linkUrl: newAdLinkUrl.trim() || undefined,
        adSenseCode: newAdSenseCode.trim() || undefined, isActive: newAdActive as 0 | 1,
      },
      { onSuccess: () => { setEditingAd(null); toast.success("تم حفظ الإعلان!"); } },
    );
  };
  const handleRemoveAd = (id: string) => {
    if (!confirm("هل تريد حذف هذا الإعلان؟")) return;
    adsRemove.mutate({ id: Number(id) });
  };

  const handleToggleRecommended = (programId: string, episodeId: string) => {
    const prog = programs.find((p) => p.id === programId);
    if (!prog) return;
    // toggle: if already this episode, unset; otherwise set it
    const newId = prog.recommendedEpisodeId === Number(episodeId) ? null : Number(episodeId);
    programRecommend.mutate({ programId: Number(programId), episodeId: newId });
  };
  const { data: serverCategories, isLoading: categoriesLoading } = trpc.admin.categories.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const videoCategories = serverCategories?.length ? serverCategories : ["أخبار", "تغطيات", "تقارير", "حوارات", "منوعات"];

  // Map server videos to local type
  useEffect(() => {
    if (!serverVideos) return;
    setVideos(
      serverVideos.map((v) => ({
        id: String(v.id),
        youtubeUrl: v.youtubeUrl,
        videoId: v.youtubeId,
        title: v.title,
        description: v.description ?? "",
        category: v.category ?? "",
        createdAt: v.createdAt.toISOString(),
      })),
    );
  }, [serverVideos]);

  const { data: serverReels, isLoading: reelsLoading } = trpc.admin.reels.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 15000,
  });
  const reelCreate = trpc.admin.reels.create.useMutation({
    onSuccess: () => utils.admin.reels.invalidate(),
    onError: (err) => toast.error(err.message || "حدث خطأ في إضافة الريل"),
  });
  const reelUpdate = trpc.admin.reels.update.useMutation({
    onSuccess: () => utils.admin.reels.invalidate(),
    onError: (err) => toast.error(err.message || "حدث خطأ في حفظ الريل"),
  });
  const reelRemove = trpc.admin.reels.remove.useMutation({
    onSuccess: () => utils.admin.reels.invalidate(),
    onError: (err) => toast.error(err.message || "حدث خطأ في حذف الريل"),
  });
  const reelReorder = trpc.admin.reels.reorder.useMutation({
    onError: (err) => toast.error(err.message || "حدث خطأ في إعادة الترتيب"),
  });
  const reelResetClicks = trpc.admin.reels.resetClickCount.useMutation({
    onSuccess: () => utils.admin.reels.invalidate(),
    onError: (err) => toast.error(err.message || "حدث خطأ في إعادة تعيين العداد"),
  });

  // Map server reels to local type
  useEffect(() => {
    if (!serverReels) return;
    setReels(
      serverReels.map((r) => ({
        id: String(r.id),
        url: r.url,
        title: r.title,
        description: r.description ?? "",
        platform: r.platform ?? "youtube",
        clickCount: Number(r.clickCount ?? 0),
        createdAt: r.createdAt.toISOString(),
      })),
    );
  }, [serverReels]);

  // Map server programs to local types
  useEffect(() => {
    if (!serverPrograms) return;
    setPrograms(serverPrograms.programs.map((p) => ({
      id: String(p.id),
      title: p.title,
      description: p.description ?? "",
      imageUrl: p.imageUrl ?? "",
      recommendedEpisodeId: p.recommendedEpisodeId ?? null,
      createdAt: p.createdAt.toISOString(),
    })));
    const mapped: Record<string, AdminEpisode[]> = {};
    Object.entries(serverPrograms.episodesByProgram ?? {}).forEach(([programId, eps]) => {
      mapped[programId] = (eps ?? []).map((e) => ({
        id: String(e.id),
        programId: programId,
        seasonId: e.seasonId ?? null,
        youtubeUrl: e.youtubeUrl,
        youtubeId: e.youtubeId,
        title: e.title,
        description: e.description ?? "",
        viewCount: Number(e.viewCount ?? 0),
        broadcastDay: e.broadcastDay ?? null,
        broadcastTime: e.broadcastTime ?? null,
        createdAt: e.createdAt.toISOString(),
      }));
    });
    setEpisodesByProgram(mapped);
    const mappedSeasons: Record<string, AdminProgramSeason[]> = {};
    Object.entries(serverPrograms.seasonsByProgram ?? {}).forEach(([programId, seasons]) => {
      mappedSeasons[programId] = (seasons ?? [])
        .filter((season) => season.id !== null)
        .map((season) => ({
          id: Number(season.id),
          programId: Number(season.programId),
          title: season.title,
          sortOrder: Number(season.sortOrder),
        }));
    });
    setSeasonsByProgram(mappedSeasons);
  }, [serverPrograms]);

  // Map server news to local type
  useEffect(() => {
    if (!serverNews) return;
    setNews(
      serverNews.map((n) => ({
        id: String(n.id),
        title: n.title,
        description: n.description ?? "",
        imageUrl: n.imageUrl ?? "",
        fullContent: n.fullContent ?? "",
        category: n.category ?? "أخبار",
        contentType: n.contentType ?? "خبر",
        isInfographic: Boolean(n.isInfographic),
        mediaItemsText: formatMediaItems(readEditorialJson<EditorialMediaItem>(n.mediaItemsJson)),
        infographicLead: n.infographicLead ?? "",
        infographicFactsText: formatFacts(readEditorialJson<EditorialFact>(n.infographicFactsJson)),
        scheduledPublishAt: n.scheduledPublishAt ? new Date(n.scheduledPublishAt).toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
    );
  }, [serverNews]);


  // Load managed categories after login
  useEffect(() => {
    if (!serverCategories || categoriesLoaded) return;
    setCategoriesLoaded(true);
    setManagedCategories([...serverCategories]);
  }, [serverCategories, categoriesLoaded]);

  // Save managed categories list

  const handleSaveCategories = () => {
    categoriesSave.mutate({ categories: managedCategories });
  };

  const handleAddCategory = () => {
    const name = newCategoryName.trim();
    if (!name) {
      toast.error("يرجى إدخال اسم القسم");
      return;
    }
    if (managedCategories.some((c) => c === name)) {
      toast.error("هذا القسم موجود بالفعل");
      return;
    }
    setManagedCategories([...managedCategories, name]);
    setNewCategoryName("");
  };

  const handleRemoveCategory = (cat: string) => {
    setManagedCategories(managedCategories.filter((c) => c !== cat));
  };

  const handleChangePassword = () => {
    if (!currentPw.trim() || !newPw.trim() || !confirmPw.trim()) {
      toast.error("يرجى ملء جميع الحقول");
      return;
    }
    if (newPw.length < 6) {
      toast.error("يجب أن تكون كلمة المرور الجديدة 6 أحرف على الأقل");
      return;
    }
    if (newPw !== confirmPw) {
      toast.error("كلمة المرور الجديدة وتأكيدها غير متطابقتين");
      return;
    }
    if (currentPw === newPw) {
      toast.error("كلمة المرور الجديدة يجب أن تختلف عن الحالية");
      return;
    }
    passwordChange.mutate({ currentPassword: currentPw, newPassword: newPw });
  };

  // Load live stream setting after login
  useEffect(() => {
    if (!serverSettings) return;
    const liveData = serverSettings["cplus_live_stream"];
    if (liveData) {
      try {
        const parsed: AdminLiveStream = JSON.parse(liveData);
        setCurrentLive(parsed);
        setLiveUrl(parsed.youtubeUrl || "");
        setLiveTitle(parsed.title || "");
        setIsLive(parsed.isLive || false);
      } catch {}
    }
    // Expected next-stream time
    const nextRaw = serverSettings["cplus_next_stream_at"];
    if (nextRaw) {
      const ms = Number(nextRaw);
      if (Number.isFinite(ms) && ms > Date.now()) {
        setNextStreamAt(new Date(ms).toISOString().slice(0, 16));
      }
    }
  }, [serverSettings]);

  // Check whether the browser already holds a valid admin session cookie
  useEffect(() => {
    if (authChecked) return;
    const timer = setTimeout(() => {
      // A successful protected call proves a valid signed admin session cookie exists
      utils.admin.settings.get
        .fetch()
        .then(() => setIsAuthenticated(true))
        .catch(() => {})
        .finally(() => setAuthChecked(true));
    }, 100);
    return () => clearTimeout(timer);
  }, [authChecked, utils]);

  // Server mutations
  const settingsSet = trpc.admin.settings.set.useMutation({
    onSuccess: () => utils.admin.settings.invalidate(),
    onError: () => toast.error("حدث خطأ في الحفظ، حاول مرة أخرى"),
  });
  const videoCreate = trpc.admin.videos.create.useMutation({
    onSuccess: () => utils.admin.videos.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const videoUpdate = trpc.admin.videos.update.useMutation({
    onSuccess: () => utils.admin.videos.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const videoRemove = trpc.admin.videos.remove.useMutation({
    onSuccess: () => utils.admin.videos.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const videoReorder = trpc.admin.videos.reorder.useMutation({
    onSuccess: () => utils.admin.videos.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const newsCreate = trpc.admin.news.create.useMutation({
    onSuccess: (res) => {
      if (res && res.id) setLastCreatedNewsId(res.id);
      utils.admin.news.invalidate();
      utils.admin.activity.invalidate();
    },
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const newsUpdate = trpc.admin.news.update.useMutation({
    onSuccess: () => {
      utils.admin.news.invalidate();
      utils.admin.activity.invalidate();
    },
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const newsRemove = trpc.admin.news.remove.useMutation({
    onSuccess: () => {
      utils.admin.news.invalidate();
      utils.admin.activity.invalidate();
    },
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });

  // Activity log
  const { data: serverActivity } = trpc.admin.activity.list.useQuery(undefined, {
    enabled: isAuthenticated && activeTab === "activity",
    refetchInterval: 30000,
  });
  const activities: AdminActivity[] = useMemo(
    () =>
      (serverActivity ?? []).map((a) => ({
        id: String(a.id),
        actor: a.actor,
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId,
        summary: a.summary,
        createdAt: a.createdAt.toISOString(),
      })),
    [serverActivity],
  );
  const breakingSave = trpc.admin.breakingNews.save.useMutation({
    onSuccess: () => utils.admin.breakingNews.invalidate(),
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const breaking: BreakingNewsItem[] = (serverBreaking ?? []).map((b) => ({
    id: String(b.id),
    text: b.headline,
    imageUrl: b.imageUrl ?? undefined,
    newsUrl: b.newsUrl ?? undefined,
    isActive: b.isActive as "yes" | "no",
  }));
  const { data: instagramLog } = trpc.admin.instagramPublishLog.list.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const categoriesSave = trpc.admin.categories.save.useMutation({
    onSuccess: () => {
      utils.admin.categories.invalidate();
      utils.content.categories.invalidate();
      toast.success("تم حفظ الأقسام بنجاح! تظهر الآن في الصفحة الرئيسية");
    },
    onError: () => toast.error("حدث خطأ، حاول مرة أخرى"),
  });
  const passwordChange = trpc.admin.password.change.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        setCurrentPw("");
        setNewPw("");
        setConfirmPw("");
        toast.success("تم تغيير كلمة المرور بنجاح!");
      } else {
        toast.error(res.error);
      }
    },
    onError: () => toast.error("حدث خطأ في تغيير كلمة المرور"),
  });
  const adminLogout = trpc.auth.logout.useMutation();

  // Handle login (server-verified, signed cookie)
  const loginMutation = trpc.adminLogin.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        setIsAuthenticated(true);
        toast.success("تم تسجيل الدخول بنجاح");
      } else {
        toast.error("اسم المستخدم أو كلمة المرور غير صحيحة");
      }
    },
    onError: () => toast.error("فشل الاتصال بالخادم"),
  });

  const handleLogin = () => {
    if (!username.trim() || !password.trim()) {
      toast.error("يرجى إدخال اسم المستخدم وكلمة المرور");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
    setPassword("");
  };

  // Save live stream to database (shared - visible to all users)
  const saveLiveStream = (data: AdminLiveStream) => {
    settingsSet.mutate({ key: "cplus_live_stream", value: JSON.stringify(data) });
    setCurrentLive(data);
    setLiveUrl(data.youtubeUrl);
    setLiveTitle(data.title);
    setIsLive(data.isLive);
  };

  // Start/Update live stream
  const handleStartLive = () => {
    const videoId = extractVideoId(liveUrl);
    if (!videoId) {
      toast.error("يرجى إدخال رابط يوتيوب صحيح");
      return;
    }

    const liveData: AdminLiveStream = {
      youtubeUrl: liveUrl,
      videoId,
      isLive: true,
      title: liveTitle || "بث مباشر",
    };

    saveLiveStream(liveData);
    toast.success("تم بدء البث المباشر! سيظهر في الصفحة الرئيسية");
  };

  // Stop live stream (also saves the expected next-stream time and fires the "انتهى البث" push notification)
  const handleStopLive = () => {
    const liveData: AdminLiveStream = {
      youtubeUrl: currentLive?.youtubeUrl || "",
      videoId: "",
      isLive: false,
      title: "",
    };
    saveLiveStream(liveData);
    // Save the expected next-stream time and end the session on the server (triggers the end notification)
    if (nextStreamAt.trim()) {
      const ms = new Date(nextStreamAt.trim()).getTime();
      if (Number.isFinite(ms) && ms > Date.now()) {
        settingsSet.mutate({ key: "cplus_next_stream_at", value: String(ms) });
      }
    } else {
      settingsSet.mutate({ key: "cplus_next_stream_at", value: null });
    }
    settingsSet.mutate({ key: "cplus_live_stream", value: null });
    toast.success("تم إيقاف البث المباشر وإرسال إشعار «انتهى البث» للمشتركين");
    setIsLive(false);
  };

  const handleCheckPlaylistLink = () => {
    const url = playlistUrl.trim();
    const sourceType = playlistSourceType;
    if (!url) {
      toast.error("يرجى إدخال رابط البث أولاً");
      resetPlaylistValidation();
      return;
    }

    const requestId = ++playlistValidationRequestRef.current;
    const checkKey = `${sourceType}:${url}`;
    setPlaylistValidation(null);
    setPlaylistCheckKey(null);
    streamPlaylistCheck.mutate(
      { sourceType, url },
      {
        onSuccess: (result) => {
          if (requestId !== playlistValidationRequestRef.current) return;
          setPlaylistValidation(result);
          setPlaylistCheckKey(checkKey);
          if (result.ok) {
            toast.success(`نجح فحص الرابط: ${result.message}`);
          } else {
            toast.error(result.message || "فشل فحص الرابط");
          }
        },
        onError: (error) => {
          if (requestId !== playlistValidationRequestRef.current) return;
          const failedResult: AdminStreamLinkCheckResult = {
            ok: false,
            sourceType,
            status: null,
            contentType: null,
            responseTimeMs: 0,
            finalUrl: null,
            message: error.message || "تعذر تنفيذ فحص الرابط",
            hls: null,
          };
          setPlaylistValidation(failedResult);
          setPlaylistCheckKey(checkKey);
          toast.error(failedResult.message);
        },
      },
    );
  };

  const handleSavePlaylistItem = () => {
    const trimmedUrl = playlistUrl.trim();
    const isHlsUrl = /^https?:\/\/.+\.m3u8(?:[?#].*)?$/i.test(trimmedUrl);
    const youtubeId = extractVideoId(trimmedUrl);
    if (playlistSourceType === "youtube" && !youtubeId) {
      toast.error("يرجى إدخال رابط YouTube صحيح");
      return;
    }
    if (playlistSourceType === "hls" && !isHlsUrl) {
      toast.error("يرجى إدخال رابط HLS صحيح ينتهي بامتداد m3u8");
      return;
    }
    if (playlistSourceType !== "youtube" && playlistSourceType !== "hls") {
      const detected = detectStream(trimmedUrl);
      if (!detected.ok) {
        toast.error(detected.error);
        return;
      }
      if (detected.kind !== playlistSourceType) {
        toast.error("نوع المصدر المختار لا يطابق الرابط");
        return;
      }
    }
    if (!playlistTitle.trim()) {
      toast.error("يرجى إدخال عنوان للبث");
      return;
    }
    if (!playlistLinkValidated) {
      toast.error("يجب فحص الرابط بنجاح قبل حفظه أو تفعيله");
      return;
    }
    const payload = {
      youtubeUrl: trimmedUrl,
      youtubeId: playlistSourceType === "youtube" ? youtubeId : playlistSourceType,
      title: playlistTitle.trim(),
      sourceType: playlistSourceType,
    } as const;
    if (editingPlaylistId) {
      streamPlaylistUpdate.mutate({ id: editingPlaylistId, ...payload });
    } else {
      streamPlaylistCreate.mutate(payload);
    }
  };

  const handleMovePlaylistItem = (id: number, direction: -1 | 1) => {
    const orderedItems = [...(serverStreamPlaylist ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    const index = orderedItems.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= orderedItems.length) return;
    [orderedItems[index], orderedItems[target]] = [orderedItems[target], orderedItems[index]];
    streamPlaylistReorder.mutate({ idOrder: orderedItems.map((item) => item.id) });
  };

  const beginEditPlaylistItem = (item: AdminStreamPlaylistItem) => {
    resetPlaylistValidation();
    setEditingPlaylistId(item.id);
    setPlaylistUrl(item.youtubeUrl);
    setPlaylistTitle(item.title);
    setPlaylistSourceType(item.sourceType ?? "youtube");
  };

  // Add new video
  const handleAddVideo = () => {
    const videoId = extractVideoId(newVideoUrl);
    if (!videoId) {
      toast.error("يرجى إدخال رابط يوتيوب صحيح");
      return;
    }
    if (!newVideoTitle.trim()) {
      toast.error("يرجى إدخال عنوان الفيديو");
      return;
    }

    videoCreate.mutate(
      { youtubeUrl: newVideoUrl, youtubeId: videoId, title: newVideoTitle.trim(), description: newVideoDescription.trim() || undefined, category: newVideoCategory || undefined },
      {
        onSuccess: () => {
          setNewVideoUrl("");
          setNewVideoTitle("");
          setNewVideoDescription("");
          setNewVideoCategory("");
          toast.success("تمت إضافة الفيديو بنجاح! يظهر الآن لجميع الزوار");
        },
      },
    );
  };

  // Edit video
  const handleStartEditVideo = (video: AdminVideo) => {
    setEditingVideo({ ...video });
  };

  const handleSaveEditVideo = () => {
    if (!editingVideo) return;
    if (!editingVideo.title.trim()) {
      toast.error("يرجى إدخال عنوان الفيديو");
      return;
    }
    const videoId = extractVideoId(editingVideo.youtubeUrl);
    if (!videoId) {
      toast.error("يرجى إدخال رابط يوتيوب صحيح");
      return;
    }

    const { id, ...rest } = editingVideo;
    videoUpdate.mutate(
      { id: Number(id), youtubeUrl: editingVideo.youtubeUrl, youtubeId: videoId, title: editingVideo.title.trim(), description: editingVideo.description.trim() || undefined, category: editingVideo.category || undefined },
      {
        onSuccess: () => {
          setEditingVideo(null);
          if (playingVideo?.id === id) setPlayingVideo({ ...playingVideo, ...rest, videoId });
          toast.success("تم تحديث الفيديو بنجاح!");
        },
      },
    );
  };

  // Delete video
  const handleDeleteVideo = (id: string) => {
    videoRemove.mutate(
      { id: Number(id) },
      {
        onSuccess: () => {
          if (playingVideo?.id === id) setPlayingVideo(null);
          if (editingVideo?.id === id) setEditingVideo(null);
          toast.success("تم حذف الفيديو");
        },
      },
    );
  };

  // ---- Reels handlers ----
  const handleAddReel = () => {
    const platform = detectReelPlatform(newReelUrl);
    if (!platform) {
      toast.error("يرجى إدخال رابط صحيح من يوتيوب أو تيك توك أو انستغرام");
      return;
    }
    if (!newReelTitle.trim()) {
      toast.error("يرجى إدخال عنوان الريل");
      return;
    }

    reelCreate.mutate(
      { url: newReelUrl, title: newReelTitle.trim(), description: newReelDescription.trim() || undefined },
      {
        onSuccess: () => {
          setNewReelUrl("");
          setNewReelTitle("");
          setNewReelDescription("");
          toast.success("تمت إضافة الريل بنجاح! يظهر الآن لجميع الزوار");
        },
      },
    );
  };

  const handleStartEditReel = (reel: AdminReel) => {
    setEditingReel({ ...reel });
  };

  const handleSaveEditReel = () => {
    if (!editingReel) return;
    if (!editingReel.title.trim()) {
      toast.error("يرجى إدخال عنوان الريل");
      return;
    }
    const platform = detectReelPlatform(editingReel.url);
    if (!platform) {
      toast.error("يرجى إدخال رابط صحيح من يوتيوب أو تيك توك أو انستغرام");
      return;
    }

    const { id, ...rest } = editingReel;
    reelUpdate.mutate(
      { id: Number(id), url: editingReel.url, title: editingReel.title.trim(), description: editingReel.description.trim() || undefined },
      {
        onSuccess: () => {
          setEditingReel(null);
          toast.success("تم تحديث الريل بنجاح!");
        },
      },
    );
  };

  const handleDeleteReel = (id: string) => {
    reelRemove.mutate(
      { id: Number(id) },
      {
        onSuccess: () => {
          if (editingReel?.id === id) setEditingReel(null);
          toast.success("تم حذف الريل");
        },
      },
    );
  };

  // Add news
  const handleAddNews = () => {
    if (!newNewsTitle.trim()) {
      toast.error("يرجى إدخال عنوان الخبر");
      return;
    }

    const mediaItems = parseMediaItems(newNewsMediaItemsText);
    const infographicFacts = parseInfographicFacts(newNewsInfographicFactsText);
    if (!mediaItems) {
      toast.error("صيغة صور المعرض غير صحيحة. استخدم: رابط الصورة | تعليق مختصر");
      return;
    }
    if (!infographicFacts) {
      toast.error("صيغة حقائق الإنفوجرافيك غير صحيحة. استخدم: العنوان | القيمة");
      return;
    }
    const scheduledAtMs = newNewsScheduledAt ? baghdadLocalToUtcMs(newNewsScheduledAt) : null;
    newsCreate.mutate(
      { title: newNewsTitle.trim(), description: newNewsDescription.trim() || undefined, imageUrl: newNewsImageUrl.trim() || undefined, fullContent: newNewsFullContent.trim() || undefined, mediaItems, category: newNewsCategory.trim() || "أخبار", contentType: newNewsContentType, isInfographic: newNewsInfographic, infographicLead: newNewsInfographicLead.trim() || undefined, infographicFacts, scheduledPublishAt: scheduledAtMs },
      {
        onSuccess: () => {
          setNewNewsTitle("");
          setNewNewsDescription("");
          setNewNewsImageUrl("");
          setNewNewsCategory("");
          setNewNewsFullContent("");
          setNewNewsContentType("خبر");
          setNewNewsInfographic(false);
          setNewNewsMediaItemsText("");
          setNewNewsInfographicLead("");
          setNewNewsInfographicFactsText("");
          setNewNewsScheduledAt(null);
          setPollQuestion("");
          setPollOptions(["", "", ""]);
          setLastCreatedNewsId(null);
          toast.success(scheduledAtMs ? "تمت جدولة الخبر، سيظهر تلقائياً في الموعد المحدد" : "تمت إضافة الخبر بنجاح! يظهر الآن لجميع الزوار");
        },
      },
    );
  };

  // Edit news
  const handleStartEditNews = (item: AdminNews) => {
    setEditingNews({ ...item });
    setLastCreatedNewsId(null);
    setPollQuestion("");
    setPollOptions(["", "", ""]);
  };

  const handleSaveEditNews = () => {
    if (!editingNews) return;
    if (!editingNews.title.trim()) {
      toast.error("يرجى إدخال عنوان الخبر");
      return;
    }

    const mediaItems = parseMediaItems(editingNews.mediaItemsText);
    const infographicFacts = parseInfographicFacts(editingNews.infographicFactsText);
    if (!mediaItems) {
      toast.error("صيغة صور المعرض غير صحيحة. استخدم: رابط الصورة | تعليق مختصر");
      return;
    }
    if (!infographicFacts) {
      toast.error("صيغة حقائق الإنفوجرافيك غير صحيحة. استخدم: العنوان | القيمة");
      return;
    }
    const editScheduledAtMs = editingNews.scheduledPublishAt ? baghdadLocalToUtcMs(editingNews.scheduledPublishAt) : null;
    newsUpdate.mutate(
      { id: Number(editingNews.id), title: editingNews.title.trim(), description: editingNews.description.trim() || undefined, imageUrl: editingNews.imageUrl.trim() || undefined, fullContent: editingNews.fullContent.trim() || undefined, mediaItems, category: editingNews.category.trim() || "أخبار", contentType: editingNews.contentType, isInfographic: editingNews.isInfographic, infographicLead: editingNews.infographicLead.trim() || undefined, infographicFacts, scheduledPublishAt: editScheduledAtMs ?? null },
      {
        onSuccess: () => {
          setEditingNews(null);
          toast.success("تم تحديث الخبر بنجاح!");
        },
      },
    );
  };

  // Delete news
  const handleDeleteNews = (id: string) => {
    newsRemove.mutate(
      { id: Number(id) },
      {
        onSuccess: () => {
          if (editingNews?.id === id) setEditingNews(null);
          toast.success("تم حذف الخبر");
        },
      },
    );
  };

  // Breaking news
  const handleAddBreakingNews = () => {
    if (!newBreakingText.trim()) {
      toast.error("يرجى إدخال نص الخبر العاجل");
      return;
    }

    breakingSave.mutate(
      {
        items: [
          ...breaking.map((b) => ({ headline: b.text, imageUrl: b.imageUrl ?? null, newsUrl: b.newsUrl ?? null, isActive: b.isActive })),
          { headline: newBreakingText.trim(), imageUrl: newBreakingImageUrl.trim() || null, newsUrl: SITE_URL, isActive: "yes" as const },
        ],
      },
      {
        onSuccess: () => {
          setNewBreakingText("");
          setNewBreakingImageUrl("");
          toast.success("تمت إضافة الخبر العاجل! يظهر الآن لجميع الزوار");
        },
        onError: () => toast.error("حدث خطأ أثناء إضافة الخبر العاجل، حاول مرة أخرى"),
      },
    );
  };

  const handleStartEditBreaking = (item: BreakingNewsItem) => {
    setEditingBreaking({ ...item });
  };

  const handleSaveEditBreaking = () => {
    if (!editingBreaking) return;
    if (!editingBreaking.text.trim()) {
      toast.error("يرجى إدخال نص الخبر");
      return;
    }

    breakingSave.mutate(
      {
        items: breaking.map((b) =>
          b.id === editingBreaking.id
            ? { headline: editingBreaking.text.trim(), imageUrl: editingBreaking.imageUrl ?? null, newsUrl: editingBreaking.newsUrl ?? null, isActive: editingBreaking.isActive }
            : { headline: b.text, imageUrl: b.imageUrl ?? null, newsUrl: b.newsUrl ?? null, isActive: b.isActive },
        ),
      },
      {
        onSuccess: () => {
          setEditingBreaking(null);
          toast.success("تم تحديث الخبر العاجل!");
        },
        onError: () => toast.error("حدث خطأ أثناء تحديث الخبر العاجل، حاول مرة أخرى"),
      },
    );
  };

  const handleDeleteBreakingNews = (id: string) => {
    breakingSave.mutate(
      {
        items: breaking
          .filter((b) => b.id !== id)
          .map((b) => ({ headline: b.text, imageUrl: b.imageUrl ?? null, newsUrl: b.newsUrl ?? null, isActive: b.isActive })),
      },
      {
        onSuccess: () => {
          if (editingBreaking?.id === id) setEditingBreaking(null);
          toast.success("تم حذف الخبر العاجل");
        },
        onError: () => toast.error("حدث خطأ أثناء حذف الخبر العاجل، حاول مرة أخرى"),
      },
    );
  };

  // ---- Programs handlers ----
  const handleProgramImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("يرجى اختيار ملف صورة");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("حجم الصورة يتجاوز 4 ميغابايت");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      programUploadImage.mutate({ base64: result, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };

  const handleAddProgram = () => {
    if (!newProgramTitle.trim()) {
      toast.error("يرجى إدخال عنوان البرنامج");
      return;
    }
    programCreate.mutate(
      { title: newProgramTitle.trim(), description: newProgramDescription.trim() || undefined, imageUrl: newProgramImageUrl.trim() || undefined },
      {
        onSuccess: () => {
          setNewProgramTitle("");
          setNewProgramDescription("");
          setNewProgramImageUrl("");
          toast.success("تمت إضافة البرنامج بنجاح!");
        },
      },
    );
  };

  const handleStartEditProgram = (program: AdminProgram) => {
    setEditingProgram({ ...program });
    setSelectedProgram(program);
  };

  const handleSaveEditProgram = () => {
    if (!editingProgram) return;
    if (!editingProgram.title.trim()) {
      toast.error("يرجى إدخال عنوان البرنامج");
      return;
    }
    const { id, ...rest } = editingProgram;
    programUpdate.mutate(
      { id: Number(id), title: editingProgram.title.trim(), description: editingProgram.description.trim() || undefined, imageUrl: editingProgram.imageUrl.trim() || undefined },
      {
        onSuccess: () => {
          setEditingProgram(null);
          toast.success("تم تحديث البرنامج بنجاح!");
        },
      },
    );
  };

  const handleDeleteProgram = (id: string) => {
    programRemove.mutate(
      { id: Number(id) },
      {
        onSuccess: () => {
          if (selectedProgram?.id === id) setSelectedProgram(null);
          if (editingProgram?.id === id) setEditingProgram(null);
          toast.success("تم حذف البرنامج وحلقاته");
        },
      },
    );
  };

  // Drag and drop reorder for programs
  const handleDragEndPrograms = (result: DropResult) => {
    if (!result.destination) return;
    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;
    if (sourceIndex === destIndex) return;
    const updated = [...programs];
    const [moved] = updated.splice(sourceIndex, 1);
    updated.splice(destIndex, 0, moved);
    setPrograms(updated);
    programReorder.mutate({ idOrder: updated.map((p) => Number(p.id)) });
    toast.success("تم إعادة ترتيب البرامج");
  };

  // ---- Episodes handlers ----
  const handleAddSeason = () => {
    if (!selectedProgram) return;
    if (!newSeasonTitle.trim()) {
      toast.error("يرجى إدخال اسم الموسم");
      return;
    }
    programSeasonCreate.mutate(
      { programId: Number(selectedProgram.id), title: newSeasonTitle.trim() },
      {
        onSuccess: () => {
          setNewSeasonTitle("");
          toast.success("تمت إضافة الموسم");
        },
      },
    );
  };

  const handleAddEpisode = () => {
    if (!selectedProgram) {
      toast.error("يرجى اختيار برنامج أولًا");
      return;
    }
    const videoId = extractVideoId(newEpisodeUrl);
    if (!videoId) {
      toast.error("يرجى إدخال رابط يوتيوب صحيح");
      return;
    }
    if (!newEpisodeTitle.trim()) {
      toast.error("يرجى إدخال عنوان الحلقة");
      return;
    }
    episodeCreate.mutate(
      {
        programId: Number(selectedProgram.id),
        youtubeUrl: newEpisodeUrl,
        youtubeId: videoId,
        title: newEpisodeTitle.trim(),
        description: newEpisodeDescription.trim() || undefined,
        seasonId: newEpisodeSeasonId === "none" ? null : Number(newEpisodeSeasonId),
        broadcastDay: newEpisodeBroadcastDay === "none" ? null : newEpisodeBroadcastDay,
        broadcastTime: newEpisodeBroadcastTime.trim() || null,
      },
      {
        onSuccess: () => {
          setNewEpisodeUrl("");
          setNewEpisodeTitle("");
          setNewEpisodeDescription("");
          setNewEpisodeBroadcastDay("none");
          setNewEpisodeBroadcastTime("");
          setNewEpisodeSeasonId("none");
          toast.success("تمت إضافة الحلقة بنجاح! تظهر الآن لجميع الزوار");
        },
      },
    );
  };

  const handleStartEditEpisode = (episode: AdminEpisode) => {
    setNewEpisodeUrl(episode.youtubeUrl);
    setNewEpisodeTitle(episode.title);
    setNewEpisodeDescription(episode.description);
    setNewEpisodeBroadcastDay(episode.broadcastDay ?? "none");
    setNewEpisodeBroadcastTime(episode.broadcastTime ?? "");
    setNewEpisodeSeasonId(episode.seasonId ? String(episode.seasonId) : "none");
    setPlayingEpisode(episode);
  };

  const handleSaveEditEpisode = () => {
    if (!playingEpisode) return;
    const videoId = extractVideoId(newEpisodeUrl);
    if (!videoId) {
      toast.error("يرجى إدخال رابط يوتيوب صحيح");
      return;
    }
    if (!newEpisodeTitle.trim()) {
      toast.error("يرجى إدخال عنوان الحلقة");
      return;
    }
    const { id, ...rest } = playingEpisode;
    episodeUpdate.mutate(
      {
        id: Number(id),
        youtubeUrl: newEpisodeUrl,
        youtubeId: videoId,
        title: newEpisodeTitle.trim(),
        description: newEpisodeDescription.trim() || undefined,
        seasonId: newEpisodeSeasonId === "none" ? null : Number(newEpisodeSeasonId),
        broadcastDay: newEpisodeBroadcastDay === "none" ? null : newEpisodeBroadcastDay,
        broadcastTime: newEpisodeBroadcastTime.trim() || null,
      },
      {
        onSuccess: () => {
          setPlayingEpisode(null);
          toast.success("تم تحديث الحلقة بنجاح!");
        },
      },
    );
  };

  const handleDeleteEpisode = (id: string) => {
    episodeRemove.mutate(
      { id: Number(id) },
      {
        onSuccess: () => {
          if (playingEpisode?.id === id) setPlayingEpisode(null);
          toast.success("تم حذف الحلقة");
        },
      },
    );
  };

  // Drag and drop reorder for episodes
  const handleDragEndEpisodes = (result: DropResult) => {
    if (!result.destination || !selectedProgram) return;
    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;
    if (sourceIndex === destIndex) return;
    const currentEpisodes = episodesByProgram[selectedProgram.id] ?? [];
    const updated = [...currentEpisodes];
    const [moved] = updated.splice(sourceIndex, 1);
    updated.splice(destIndex, 0, moved);
    setEpisodesByProgram({ ...episodesByProgram, [selectedProgram.id]: updated });
    episodeReorder.mutate({ programId: Number(selectedProgram.id), idOrder: updated.map((e) => Number(e.id)) });
    toast.success("تم إعادة ترتيب الحلقات");
  };

  // Drag and drop reorder (videos)
  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;

    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;

    if (sourceIndex === destIndex) return;

    const updatedVideos = [...videos];
    const [moved] = updatedVideos.splice(sourceIndex, 1);
    updatedVideos.splice(destIndex, 0, moved);

    setVideos(updatedVideos);
    videoReorder.mutate({ idOrder: updatedVideos.map((v) => Number(v.id)) });
    toast.success("تم إعادة ترتيب الفيديوهات");
  };

  // Drag and drop reorder (reels)
  const handleReelDragEnd = (result: DropResult) => {
    if (!result.destination) return;

    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;

    if (sourceIndex === destIndex) return;

    const updatedReels = [...reels];
    const [moved] = updatedReels.splice(sourceIndex, 1);
    updatedReels.splice(destIndex, 0, moved);

    setReels(updatedReels);
    reelReorder.mutate({ ids: updatedReels.map((r) => Number(r.id)) });
    toast.success("تم إعادة ترتيب الريلزات");
  };

  const handleResetReelClicks = (reel: AdminReel) => {
    reelResetClicks.mutate({ id: Number(reel.id) });
    toast.success("تم إعادة تعيين عداد النقرات");
  };

  // Logout
  const handleLogout = () => {
    adminLogout.mutate(undefined, {
      onSuccess: () => {
        setIsAuthenticated(false);
        toast.info("تم تسجيل الخروج");
      },
    });
  };

  // Login Screen
  if (!isAuthenticated) {
    return (
      <div className="cplus-spatial min-h-screen bg-[#0f1130] flex items-center justify-center p-4" dir="rtl">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="w-full max-w-md bg-[#1a1d5a]/80 backdrop-blur-xl border border-[#FFD015]/20 rounded-2xl p-8 shadow-2xl"
        >
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-[#222590] flex items-center justify-center mx-auto mb-4 border border-[#FFD015]/30">
              <Lock className="w-8 h-8 text-[#FFD015]" />
            </div>
            <h1 className="text-2xl font-black text-white mb-1">لوحة التحكم</h1>
            <p className="text-sm text-white/50">CPlus TV - قناة سي بلس الفضائية</p>
          </div>

          <div className="space-y-4">
            <div className="relative">
              <LogIn className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
              <Input
                type="text"
                placeholder="اسم المستخدم"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
              />
            </div>

            <div className="relative">
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
              <Input
                type="password"
                placeholder="كلمة المرور"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
              />
            </div>

            <Button
              onClick={handleLogin}
              className="w-full h-12 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold text-base rounded-xl transition-all duration-200 hover:scale-[1.02]"
            >
              <LogIn className="w-4 h-4 ml-2" />
              دخول
            </Button>
          </div>

          <div className="mt-6 text-center">
            <a href="/" className="text-xs text-white/40 hover:text-[#FFD015] transition-colors flex items-center justify-center gap-1">
              <ArrowRight className="w-3 h-3" />
              العودة للموقع
            </a>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="cplus-spatial min-h-screen bg-[#0f1130]" dir="rtl">
      {/* Admin Header */}
      <header className="bg-[#1a1d5a] border-b border-[#FFD015]/10 shadow-lg sticky top-0 z-50">
        <div className="container flex items-center justify-between py-4">
          <div className="flex items-center gap-4">
            <a href="/" className="flex items-center gap-3">
              <img
                src="/media/logo_60536596.webp"
                alt="CPlus TV"
                className="h-12 w-12 object-contain"
              />
              <div>
                <h1 className="text-lg font-black text-white">
                  CPlus <span className="text-[#FFD015]">TV</span>
                </h1>
                <p className="text-xs text-white/50">لوحة التحكم</p>
              </div>
            </a>
          </div>

          <div className="flex items-center gap-3">
            <a href="/" className="text-xs text-white/50 hover:text-[#FFD015] transition-colors flex items-center gap-1">
              <ArrowRight className="w-3.5 h-3.5" />
              عرض الموقع
            </a>
            <Button
              onClick={handleLogout}
              variant="outline"
              size="sm"
              className="border-white/10 text-white/50 hover:text-white hover:bg-white/5 text-xs"
            >
              خروج
            </Button>
          </div>
        </div>
      </header>

      {/* Admin Content */}
      <main className="container py-8">
        {/* Tabs */}
        <div className="flex items-center gap-2 mb-8 flex-wrap">
          <button
            onClick={() => setActiveTab("live")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "live"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Radio className="w-4 h-4" />
            البث المباشر
          </button>
          <button
            onClick={() => setActiveTab("reports")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "reports"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            بلاغات البث
            {(serverStreamReports ?? []).filter((report) => report.status === "new").length > 0 && (
              <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] text-white">
                {(serverStreamReports ?? []).filter((report) => report.status === "new").length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("breaking")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "breaking"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            شريط عاجل
          </button>
          <button
            onClick={() => setActiveTab("videos")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "videos"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Play className="w-4 h-4" />
            الفيديوهات
          </button>
          <button
            onClick={() => setActiveTab("reels")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "reels"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Film className="w-4 h-4" />
            الريلزات
          </button>
          <button
            onClick={() => setActiveTab("news")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "news"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Newspaper className="w-4 h-4" />
            الأخبار
          </button>
          <button
            onClick={() => setActiveTab("programs")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "programs"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Video className="w-4 h-4" />
            البرامج
          </button>
          <button
            onClick={() => setActiveTab("academy")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "academy"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            الأكاديمية
          </button>
          <button
            onClick={() => setActiveTab("subs")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "subs"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Send className="w-4 h-4" />
            المشاركات
          </button>
          <button
            onClick={() => setActiveTab("ads")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "ads"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Megaphone className="w-4 h-4" />
            الإعلانات
          </button>
          <button
            onClick={() => setActiveTab("settings")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "settings"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Settings className="w-4 h-4" />
            الإعدادات
          </button>
          <button
            onClick={() => setActiveTab("stats")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "stats"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <Users className="w-4 h-4" />
            الزوار والتعليقات
          </button>
          <button
            onClick={() => setActiveTab("activity")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "activity"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
                    >
            <History className="w-4 h-4" />
            سجل النشاط
          </button>
          <button
            onClick={() => setActiveTab("lamma")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 ${
              activeTab === "lamma"
                ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                : "bg-white/5 text-white/50 hover:bg-white/10 border border-white/10"
            }`}
          >
            <UsersPlus className="w-4 h-4" />
            لمة
          </button>
        </div>
        {/* Global search bar */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/35" />
            <input
              type="text"
              value={globalSearchQuery}
              onChange={(e) => {
                setGlobalSearchQuery(e.target.value);
                setGlobalSearchOpen(e.target.value.trim().length >= 2);
              }}
              onFocus={() => {
                if (globalSearchQuery.trim().length >= 2) setGlobalSearchOpen(true);
              }}
              placeholder="ابحث في الأخبار والبرامج والريلزات..."
              className="w-full h-12 pr-11 pl-4 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-1 focus:ring-[#FFD015]/20 outline-none text-sm"
            />
            {globalSearchQuery && (
              <button
                onClick={() => {
                  setGlobalSearchQuery("");
                  setGlobalSearchOpen(false);
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            {globalSearchOpen && (
              <div className="absolute z-40 top-full mt-2 w-full bg-[#1a1d5a] border border-white/10 rounded-xl shadow-2xl overflow-hidden">
                {globalSearch.isLoading ? (
                  <div className="p-4 text-center text-white/40 text-sm">جاري البحث...</div>
                ) : globalSearch.isError ? (
                  <div className="p-4 text-center text-red-300 text-sm">حدث خطأ أثناء البحث</div>
                ) : !globalSearch.data?.items.length ? (
                  <div className="p-4 text-center text-white/40 text-sm">
                    لا توجد نتائج مطابقة لـ «{globalSearchQuery}»
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto">
                    {(["news", "program", "reel"] as const).map((type) => {
                      const items = globalSearch.data!.items.filter((i) => i.type === type);
                      if (!items.length) return null;
                      const label = type === "news" ? "الأخبار" : type === "program" ? "البرامج" : "الريلزات";
                      return (
                        <div key={type}>
                          <div className="px-4 pt-3 pb-1 text-[11px] font-bold text-[#FFD015]/80 flex items-center justify-between">
                            <span>{label}</span>
                            <span className="text-white/35 font-normal">{items.length}</span>
                          </div>
                          {items.map((item) => (
                            <button
                              key={`${item.type}-${item.id}`}
                              onClick={() => goToSearchResult(item)}
                              className="w-full text-right px-4 py-2.5 hover:bg-white/5 border-b border-white/5 flex items-start gap-3 transition-colors"
                            >
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-white truncate">{item.title}</div>
                                {item.snippet && (
                                  <div className="text-xs text-white/45 line-clamp-1 mt-0.5">{item.snippet}</div>
                                )}
                                <div className="text-[10px] text-white/30 mt-0.5">
                                  {type === "reel" ? reelPlatformLabel(item.category as never) : item.category} —{" "}
                                  {new Date(item.createdAt).toLocaleString("ar-IQ")}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <AnimatePresence mode="wait">
          {activeTab === "live" ? (
            <motion.div
              key="live"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              {/* Live Stream Status */}
              <div className={`rounded-2xl p-6 mb-6 border ${isLive ? "border-green-500/30 bg-green-500/5" : "border-white/10 bg-white/5"}`}>
                <div className="flex items-center gap-3 mb-4">
                  {isLive ? (
                    <>
                      <div className="w-3 h-3 bg-green-500 rounded-full animate-live-pulse" />
                      <span className="text-sm font-bold text-green-400">البث المباشر نشط</span>
                    </>
                  ) : (
                    <>
                      <div className="w-3 h-3 bg-gray-500 rounded-full" />
                      <span className="text-sm font-bold text-gray-400">لا يوجد بث مباشر</span>
                    </>
                  )}
                </div>

                {isLive && currentLive && (
                  <div className="mb-4 p-4 rounded-xl bg-black/30 border border-white/5">
                    <div className="flex items-center gap-3">
                      <div className="aspect-video w-40 rounded-lg overflow-hidden bg-black">
                        <img
                          src={`https://i.ytimg.com/vi/${currentLive.videoId}/hqdefault.jpg`}
                          alt={currentLive.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white mb-1">{currentLive.title}</h3>
                        <p className="text-xs text-white/40">{currentLive.youtubeUrl}</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div className="relative">
                    <Link2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      placeholder="الصق رابط البث المباشر من يوتيوب هنا..."
                      value={liveUrl}
                      onChange={(e) => setLiveUrl(e.target.value)}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>

                  <Input
                    placeholder="عنوان البث (مثال: بث مباشر من كربلاء)"
                    value={liveTitle}
                    onChange={(e) => setLiveTitle(e.target.value)}
                    className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                  />

                  <Input
                    type="datetime-local"
                    placeholder="موعد البث القادم المتوقع"
                    value={nextStreamAt}
                    onChange={(e) => setNextStreamAt(e.target.value)}
                    className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl [direction:ltr]"
                  />
                  <p className="text-[10px] text-white/40 -mt-2">اختياري: يُرسل للمشتركين مع إشعار «انتهى البث» عند إيقاف البث الحالي</p>

                  <div className="flex gap-3">
                    <Button
                      onClick={handleStartLive}
                      className="flex-1 h-12 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] shadow-lg shadow-red-500/20"
                    >
                      <Activity className="w-4 h-4 ml-2" />
                      {isLive ? "تحديث البث" : "بدء البث المباشر"}
                    </Button>

                    {isLive && (
                      <Button
                        onClick={handleStopLive}
                        variant="outline"
                        className="h-12 border-red-500/30 text-red-400 hover:bg-red-500/10 font-bold rounded-xl"
                      >
                        <XCircle className="w-4 h-4 ml-1" />
                        إيقاف
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <section className="mb-6 rounded-2xl border border-[#FFD015]/25 bg-[#FFD015]/[0.045] p-6">
                <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-black text-[#FFD015]">
                      <MonitorPlay className="h-4 w-4" />
                      قائمة البث المتتابعة
                    </h3>
                    <p className="mt-1 max-w-2xl text-xs leading-6 text-white/55">
                      أضف أي عدد من فيديوهات أو بثوث YouTube. عند انتهاء العنصر النشط ينتقل الموقع تلقائيًا إلى التالي، ثم يعيد القائمة من البداية بعد آخر عنصر.
                    </p>
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <span className="w-fit rounded-full border border-[#FFD015]/30 bg-[#FFD015]/10 px-3 py-1 text-xs font-bold text-[#FFD015]">
                      {serverStreamPlaylist?.length ?? 0} عنصر
                    </span>
                    <Button
                      onClick={() => streamPlaylistReorderByViews.mutate()}
                      disabled={streamPlaylistReorderByViews.isPending || (serverStreamPlaylist?.length ?? 0) < 2}
                      variant="outline"
                      className="h-11 border-white/25 bg-white/5 px-4 text-sm font-black text-white hover:bg-white/10"
                    >
                      <ListOrdered className="ml-2 h-4 w-4" />
                      ترتيب حسب المشاهدات
                    </Button>
                    {playlistActive && (
                      <Button
                        onClick={() => streamPlaylistAdvanceIndex.mutate()}
                        disabled={streamPlaylistAdvanceIndex.isPending || (serverStreamPlaylist?.length ?? 0) === 0}
                        variant="outline"
                        className="h-11 border-[#FFD015]/45 bg-[#FFD015]/10 px-4 text-sm font-black text-[#FFD015] hover:bg-[#FFD015]/20"
                      >
                        <SkipForward className="ml-2 h-4 w-4" />
                        البث التالي
                      </Button>
                    )}
                    <Button
                      onClick={() => streamPlaylistSetActive.mutate({ active: !playlistActive })}
                      disabled={streamPlaylistSetActive.isPending || (serverStreamPlaylist?.length ?? 0) === 0}
                      className={
                        playlistActive
                          ? "h-11 border border-red-400/30 bg-transparent px-4 text-sm font-black text-red-300 hover:bg-red-500/10 hover:text-red-200"
                          : "h-11 bg-[#FFD015] px-4 text-sm font-black text-[#12153f] hover:bg-[#ffe16a]"
                      }
                    >
                      {playlistActive ? (
                        <>
                          <Square className="ml-2 h-4 w-4" />
                          إيقاف القائمة
                        </>
                      ) : (
                        <>
                          <Play className="ml-2 h-4 w-4" />
                          تشغيل القائمة
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-[10rem_1.35fr_1fr_auto]">
                  <select
                    value={playlistSourceType}
                    onChange={(event) => {
                      setPlaylistSourceType(event.target.value as StreamKind);
                      resetPlaylistValidation();
                    }}
                    className="h-11 rounded-lg border border-white/10 bg-white/5 px-3 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-[#FFD015]"
                    aria-label="نوع مصدر البث"
                  >
                    {STREAM_SOURCE_TYPES.map((kind) => (
                      <option key={kind} value={kind} className="bg-[#10133e]">{STREAM_SOURCE_LABELS[kind]}</option>
                    ))}
                  </select>
                  <Input
                    placeholder="الصق رابط البث (YouTube، Facebook، m3u8، mp4، أو رابط تضمين) — يُكتشف النوع تلقائياً"
                    value={playlistUrl}
                    onChange={(event) => {
                      setPlaylistUrl(event.target.value);
                      const detected = detectStream(event.target.value);
                      if (detected.ok) setPlaylistSourceType(detected.kind);
                      resetPlaylistValidation();
                    }}
                    className="h-11 border-white/10 bg-white/5 text-white placeholder:text-white/30"
                    dir="ltr"
                  />
                  <Input
                    placeholder="عنوان البث"
                    value={playlistTitle}
                    onChange={(event) => setPlaylistTitle(event.target.value)}
                    className="h-11 border-white/10 bg-white/5 text-white placeholder:text-white/30"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={handleCheckPlaylistLink}
                      disabled={streamPlaylistCheck.isPending || !playlistUrl.trim()}
                      variant="outline"
                      className="h-11 border-[#FFD015]/45 bg-[#FFD015]/10 px-3 font-black text-[#FFD015] hover:bg-[#FFD015]/20 disabled:opacity-50"
                      title="افحص الرابط من الخادم قبل الحفظ أو التفعيل"
                    >
                      <Activity className={`ml-2 h-4 w-4 ${streamPlaylistCheck.isPending ? "animate-pulse" : ""}`} />
                      {streamPlaylistCheck.isPending ? "جارٍ الفحص" : "فحص الرابط"}
                    </Button>
                    <Button
                      onClick={handleSavePlaylistItem}
                      disabled={streamPlaylistCheck.isPending || !playlistLinkValidated || streamPlaylistCreate.isPending || streamPlaylistUpdate.isPending}
                      className="h-11 flex-1 bg-[#FFD015] px-4 font-black text-[#12153f] hover:bg-[#ffe16a] disabled:cursor-not-allowed disabled:opacity-45"
                      title={!playlistLinkValidated ? "يجب فحص الرابط بنجاح قبل الحفظ" : undefined}
                    >
                      {editingPlaylistId ? <Save className="ml-2 h-4 w-4" /> : <Plus className="ml-2 h-4 w-4" />}
                      {editingPlaylistId ? "حفظ" : "إضافة"}
                    </Button>
                    {editingPlaylistId && (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setEditingPlaylistId(null);
                          setPlaylistUrl("");
                          setPlaylistTitle("");
                          resetPlaylistValidation();
                        }}
                        className="h-11 border-white/15 bg-transparent text-white/70 hover:bg-white/10 hover:text-white"
                      >
                        إلغاء
                      </Button>
                    )}
                  </div>
                </div>

                {streamPlaylistCheck.isPending && (
                  <div role="status" aria-live="polite" className="mt-4 flex items-center gap-3 rounded-xl border border-[#FFD015]/25 bg-[#FFD015]/[0.06] p-4 text-sm font-bold text-[#FFD015]">
                    <Activity className="h-4 w-4 animate-pulse" />
                    يجري فحص الرابط من الخادم. لن يتم السماح بالحفظ قبل اكتمال الفحص...
                  </div>
                )}

                {playlistValidation && !streamPlaylistCheck.isPending && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-4 rounded-xl border p-4 ${playlistValidation.ok ? "border-emerald-400/30 bg-emerald-400/[0.07]" : "border-red-400/30 bg-red-400/[0.07]"}`}
                  >
                    <div className="flex items-start gap-3">
                      {playlistValidation.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />}
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-black ${playlistValidation.ok ? "text-emerald-200" : "text-red-200"}`}>
                          {playlistValidation.ok ? "اجتاز الرابط الفحص ويمكن حفظه" : "فشل فحص الرابط ولن يُسمح بحفظه"}
                        </div>
                        <p className="mt-1 text-xs leading-6 text-white/70">{playlistValidation.message}</p>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded-lg border border-white/10 bg-black/15 p-2.5">
                        <span className="block text-white/40">حالة HTTP</span>
                        <strong className="mt-1 block text-white">{playlistValidation.status ?? "غير متاحة"}</strong>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-black/15 p-2.5">
                        <span className="block text-white/40">زمن الاستجابة</span>
                        <strong className="mt-1 block text-white">{playlistValidation.responseTimeMs.toLocaleString("ar-IQ")} مللي ثانية</strong>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-black/15 p-2.5">
                        <span className="block text-white/40">نوع المحتوى</span>
                        <strong className="mt-1 block truncate text-white" dir="ltr" title={playlistValidation.contentType ?? "غير متاح"}>{playlistValidation.contentType ?? "غير متاح"}</strong>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-black/15 p-2.5">
                        <span className="block text-white/40">نوع المصدر</span>
                        <strong className="mt-1 block text-white">{STREAM_SOURCE_LABELS[playlistValidation.sourceType]}</strong>
                      </div>
                    </div>
                    {playlistValidation.hls && (
                      <div className="mt-3 rounded-lg border border-cyan-300/15 bg-cyan-300/[0.05] p-3 text-xs text-cyan-100">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <span className="font-bold">manifest: {playlistValidation.hls.isManifest ? "صالح" : "غير صالح"}</span>
                          <span>مستويات الجودة: {playlistValidation.hls.variantCount.toLocaleString("ar-IQ")}</span>
                          <span>
                            نوع القائمة: {{ live: "مباشرة", event: "فعالية", vod: "حسب الطلب", unknown: "غير محدد" }[playlistValidation.hls.playlistType]}
                          </span>
                        </div>
                        {playlistValidation.hls.qualities.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {playlistValidation.hls.qualities.map((quality) => (
                              <span key={quality} className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-2 py-1 font-bold">{quality}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {playlistValidation.finalUrl && (
                      <p className="mt-3 truncate text-[11px] text-white/40" dir="ltr" title={playlistValidation.finalUrl}>
                        الرابط النهائي: {playlistValidation.finalUrl}
                      </p>
                    )}
                  </div>
                )}

                {(serverStreamPlaylist?.length ?? 0) > 0 ? (
                  <div className="mt-5 space-y-2">
                    {[...(serverStreamPlaylist ?? [])]
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((item, index, items) => (
                        <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0b0d2b]/60 p-3 sm:flex-row sm:items-center">
                          <div className="flex shrink-0 items-center gap-1.5 self-end rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 sm:self-auto">
                            <Eye className="h-3.5 w-3.5 text-white/40" />
                            <span className="text-sm font-black tabular-nums text-[#FFD015]" title="عدد مشاهدات هذا البث">
                              {item.views ?? 0}
                            </span>
                            <span className="text-[10px] text-white/35">مشاهدة</span>
                          </div>
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xs font-black text-[#FFD015]">
                              {index + 1}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-bold text-white">{item.title}</p>
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${item.sourceType === "hls" ? "bg-cyan-400/15 text-cyan-200" : "bg-red-400/15 text-red-200"}`}>
                                  {STREAM_SOURCE_LABELS[item.sourceType]}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-xs text-white/40" dir="ltr">{item.youtubeUrl}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleMovePlaylistItem(item.id, -1)}
                              disabled={index === 0 || streamPlaylistReorder.isPending}
                              className="h-9 w-9 text-white/60 hover:bg-white/10 hover:text-white"
                              title="تقديم في القائمة"
                            >
                              <ArrowRight className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleMovePlaylistItem(item.id, 1)}
                              disabled={index === items.length - 1 || streamPlaylistReorder.isPending}
                              className="h-9 w-9 text-white/60 hover:bg-white/10 hover:text-white"
                              title="تأخير في القائمة"
                            >
                              <ArrowRight className="h-4 w-4 rotate-180" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => beginEditPlaylistItem(item)}
                              className="h-9 w-9 text-[#FFD015] hover:bg-[#FFD015]/10 hover:text-[#ffe16a]"
                              title="تعديل"
                            >
                              <Edit3 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => streamPlaylistRemove.mutate({ id: item.id })}
                              disabled={streamPlaylistRemove.isPending}
                              className="h-9 w-9 text-red-300 hover:bg-red-500/10 hover:text-red-200"
                              title="حذف"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl border border-dashed border-white/15 bg-black/15 px-4 py-6 text-center text-sm text-white/50">
                    لا توجد عناصر في القائمة بعد. سيستمر رابط البث المفرد الحالي بالعمل إلى أن تضيف أول عنصر.
                  </div>
                )}
              </section>

              {/* Instructions */}
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-3 flex items-center gap-2">
                  <Tv className="w-4 h-4" />
                  كيفية استخدام البث المباشر
                </h3>
                <ol className="space-y-2 text-xs text-white/60">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#222590] text-[#FFD015] flex items-center justify-center text-[10px] font-bold shrink-0">1</span>
                    <span>ابدأ بث مباشر على قناة يوتيوب الخاصة بكم</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#222590] text-[#FFD015] flex items-center justify-center text-[10px] font-bold shrink-0">2</span>
                    <span>انسخ رابط البث المباشر من المتصفح</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#222590] text-[#FFD015] flex items-center justify-center text-[10px] font-bold shrink-0">3</span>
                    <span>الصق الرابط في الحقل أعلاه واضغط "بدء البث المباشر"</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#222590] text-[#FFD015] flex items-center justify-center text-[10px] font-bold shrink-0">4</span>
                    <span>سيظهر البث تلقائياً في الصفحة الرئيسية</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#222590] text-[#FFD015] flex items-center justify-center text-[10px] font-bold shrink-0">5</span>
                    <span>عند الانتهاء اضغط "إيقاف" لإزالة البث من الموقع</span>
                  </li>
                </ol>
              </div>
            </motion.div>
          ) : activeTab === "reports" ? (
            <motion.div
              key="reports"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFD015]/70">Live Support</p>
                  <h2 className="mt-1 text-2xl font-black text-white">بلاغات مشاكل البث</h2>
                  <p className="mt-2 text-sm text-white/55">راجع البلاغات الواردة من المشاهدين وحدّث حالتها دون حذف سجل البلاغ.</p>
                </div>
                <div className="rounded-2xl border border-[#FFD015]/20 bg-[#FFD015]/10 px-4 py-3 text-center">
                  <p className="text-2xl font-black text-[#FFD015]">{(serverStreamReports ?? []).filter((report) => report.status === "new").length}</p>
                  <p className="text-[11px] font-bold text-white/60">بلاغات جديدة</p>
                </div>
              </div>
              {streamReportsLoading ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-10 text-center text-sm font-bold text-white/60">جارٍ تحميل البلاغات...</div>
              ) : (serverStreamReports ?? []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-12 text-center">
                  <ShieldAlert className="mx-auto h-10 w-10 text-white/30" />
                  <p className="mt-3 font-bold text-white/70">لا توجد بلاغات بث حتى الآن</p>
                  <p className="mt-1 text-xs text-white/40">ستظهر البلاغات الجديدة هنا تلقائيًا.</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {(serverStreamReports as AdminStreamReport[]).map((report) => (
                    <div key={report.id} className="rounded-2xl border border-white/10 bg-white/[0.045] p-5 shadow-lg shadow-black/10">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${report.status === "new" ? "bg-red-500/15 text-red-200" : report.status === "resolved" ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-white/70"}`}>
                              {STREAM_REPORT_STATUS_LABELS[report.status] ?? report.status}
                            </span>
                            <span className="rounded-full bg-[#FFD015]/10 px-2.5 py-1 text-[11px] font-black text-[#FFD015]">{STREAM_ISSUE_LABELS[report.issueType] ?? report.issueType}</span>
                            <span className="rounded-full bg-cyan-400/10 px-2.5 py-1 text-[11px] font-black text-cyan-200">{STREAM_SOURCE_LABELS[report.sourceType]}</span>
                            <span className="text-[11px] text-white/35">#{report.id}</span>
                          </div>
                          <h3 className="mt-3 text-base font-black text-white">{report.streamTitle || "بلاغ عام عن البث"}</h3>
                          {report.details && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">{report.details}</p>}
                          <p className="mt-3 text-[11px] text-white/35">{new Date(report.createdAt).toLocaleString("ar-IQ")}</p>
                        </div>
                        <label className="flex shrink-0 flex-col gap-2 text-xs font-bold text-white/55">
                          تحديث الحالة
                          <select
                            value={report.status}
                            onChange={(event) => streamReportUpdateStatus.mutate({ id: report.id, status: event.target.value as AdminStreamReport["status"] })}
                            disabled={streamReportUpdateStatus.isPending}
                            className="h-10 min-w-40 rounded-lg border border-white/15 bg-[#10133e] px-3 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-[#FFD015] disabled:opacity-50"
                            aria-label={`تحديث حالة البلاغ ${report.id}`}
                          >
                            {Object.entries(STREAM_REPORT_STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
                          </select>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : activeTab === "breaking" ? (
            <motion.div
              key="breaking"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              {/* Add/Edit Breaking News */}
              <div className="rounded-2xl p-6 border border-[#FFD015]/20 bg-[#FFD015]/5 mb-6">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  {editingBreaking ? "تعديل خبر عاجل" : "إضافة خبر عاجل جديد"}
                </h3>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="relative">
                    <AlertTriangle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      placeholder="نص الخبر العاجل..."
                      value={editingBreaking ? editingBreaking.text : newBreakingText}
                      onChange={(e) => {
                        if (editingBreaking) {
                          setEditingBreaking({ ...editingBreaking, text: e.target.value });
                        } else {
                          setNewBreakingText(e.target.value);
                        }
                      }}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingBreaking ? editingBreaking.isActive === "yes" : true}
                        onChange={(e) => {
                          if (editingBreaking) {
                            setEditingBreaking({ ...editingBreaking, isActive: e.target.checked ? "yes" : "no" });
                          }
                        }}
                        className="w-4 h-4 accent-[#FFD015]"
                      />
                      <span className="text-xs text-white/60">عاجل جداً (يظهر بشريط أحمر)</span>
                    </label>
                  </div>
                  <div className="relative">
                    <ImageIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      placeholder="رابط صورة الخبر (تُستخدم في النشر على إنستغرام)..."
                      value={editingBreaking ? (editingBreaking.imageUrl ?? "") : newBreakingImageUrl}
                      onChange={(e) => {
                        if (editingBreaking) {
                          setEditingBreaking({ ...editingBreaking, imageUrl: e.target.value });
                        } else {
                          setNewBreakingImageUrl(e.target.value);
                        }
                      }}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>
                  </div>

                  <div className="flex gap-3">
                    {editingBreaking ? (
                      <>
                        <Button
                          onClick={handleSaveEditBreaking}
                          className="flex-1 h-11 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl"
                        >
                          <Save className="w-4 h-4 ml-2" />
                          حفظ التعديل
                        </Button>
                        <Button
                          onClick={() => setEditingBreaking(null)}
                          variant="outline"
                          className="h-11 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                        >
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button
                        onClick={handleAddBreakingNews}
                        className="flex-1 h-11 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl"
                      >
                        <Plus className="w-4 h-4 ml-2" />
                        إضافة الخبر العاجل
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Breaking News List */}
              {breakingLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-20 rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              ) : breaking.length > 0 ? (
                <div className="space-y-3">
                  {breaking.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`rounded-xl border p-4 flex items-center gap-4 ${
                        item.isActive === "yes"
                          ? "bg-red-500/10 border-red-500/30"
                          : "bg-white/5 border-white/10"
                      }`}
                    >
                      <AlertTriangle className={`w-5 h-5 shrink-0 ${item.isActive === "yes" ? "text-red-400" : "text-[#FFD015]"}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{item.text}</p>
                        <div className="flex items-center gap-2 mt-1">
                          {item.isActive === "yes" ? (
                            <span className="text-[10px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full">مفعّل - يظهر بالشريط</span>
                          ) : (
                            <span className="text-[10px] bg-white/10 text-white/40 px-2 py-0.5 rounded-full">متوقف مؤقتًا</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleStartEditBreaking(item)}
                          className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30 transition-colors"
                          title="تعديل"
                        >
                          <Edit3 className="w-4 h-4 text-white/40 hover:text-[#FFD015]" />
                        </button>
                        <button
                          onClick={() => handleDeleteBreakingNews(item.id)}
                          className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4 text-white/40 hover:text-red-400" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-white/30">
                  <AlertTriangle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p className="text-sm">لا توجد أخبار عاجلة بعد</p>
                </div>
              )}

              {/* Instagram Auto-Publish Status */}
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4" />
                  النشر التلقائي على إنستغرام (@cplus_tv)
                </h3>
                <p className="text-xs text-white/50 mb-4">
                  عند إضافة خبر عاجل نشط مع رابط صورة، يُنشر تلقائيًا على حساب إنستغرام كمنشور (صورة + العنوان + رابط الموقع).
                </p>
                {instagramLog && instagramLog.length > 0 ? (
                  <div className="space-y-2">
                    {instagramLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{entry.headline}</p>
                          <p className="text-[10px] text-white/40 mt-0.5">{new Date(entry.createdAt).toLocaleString("ar-IQ")}</p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-3 py-1 rounded-full whitespace-nowrap ${
                            entry.status === "published"
                              ? "bg-green-500/20 text-green-300 border border-green-500/30"
                              : entry.status === "failed"
                                ? "bg-red-500/20 text-red-300 border border-red-500/30"
                                : "bg-yellow-500/20 text-yellow-300 border border-yellow-500/30"
                          }`}
                        >
                          {entry.status === "published" ? "منشور" : entry.status === "failed" ? "فشل النشر" : "قيد الانتظار"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-white/40 text-center py-6">لا توجد عمليات نشر بعد — أضف خبرًا عاجلًا لصورة لتجربة النشر</p>
                )}
              </div>
            </motion.div>
          ) : activeTab === "videos" ? (
            <motion.div
              key="videos"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Add/Edit Video Form */}
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  {editingVideo ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editingVideo ? "تعديل الفيديو" : "إضافة فيديو جديد"}
                </h3>

                <div className="space-y-4">
                  <div className="relative">
                    <Link2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      placeholder="رابط فيديو يوتيوب..."
                      value={editingVideo ? editingVideo.youtubeUrl : newVideoUrl}
                      onChange={(e) => {
                        if (editingVideo) {
                          setEditingVideo({ ...editingVideo, youtubeUrl: e.target.value });
                        } else {
                          setNewVideoUrl(e.target.value);
                        }
                      }}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>

                  <Input
                    placeholder="عنوان الفيديو"
                    value={editingVideo ? editingVideo.title : newVideoTitle}
                    onChange={(e) => {
                      if (editingVideo) {
                        setEditingVideo({ ...editingVideo, title: e.target.value });
                      } else {
                        setNewVideoTitle(e.target.value);
                      }
                    }}
                    className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                  />

                  <Textarea
                    placeholder="وصف الفيديو (اختياري)"
                    value={editingVideo ? editingVideo.description : newVideoDescription}
                    onChange={(e) => {
                      if (editingVideo) {
                        setEditingVideo({ ...editingVideo, description: e.target.value });
                      } else {
                        setNewVideoDescription(e.target.value);
                      }
                    }}
                    className="min-h-[80px] bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl resize-none"
                  />

                  <select
                    value={editingVideo ? editingVideo.category : newVideoCategory}
                    onChange={(e) => {
                      if (editingVideo) {
                        setEditingVideo({ ...editingVideo, category: e.target.value });
                      } else {
                        setNewVideoCategory(e.target.value);
                      }
                    }}
                    className="w-full bg-white/5 border border-white/10 text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#FFD015]/50"
                  >
                    <option value="" className="bg-[#1a1d5a]">اختر القسم</option>
                    {videoCategories.map((cat) => (
                      <option key={cat} value={cat} className="bg-[#1a1d5a]">{cat}</option>
                    ))}
                  </select>

                  <div className="flex gap-3">
                    {editingVideo ? (
                      <>
                        <Button
                          onClick={handleSaveEditVideo}
                          className="flex-1 h-12 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl"
                        >
                          <Save className="w-4 h-4 ml-2" />
                          حفظ التعديل
                        </Button>
                        <Button
                          onClick={() => setEditingVideo(null)}
                          variant="outline"
                          className="h-12 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                        >
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button
                        onClick={handleAddVideo}
                        className="flex-1 h-12 bg-[#222590] hover:bg-[#1a1d5a] text-white font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] shadow-lg shadow-[#222590]/20"
                      >
                        <Plus className="w-4 h-4 ml-2" />
                        إضافة الفيديو
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Playing Video */}
              <AnimatePresence>
                {playingVideo && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl p-4 border border-[#FFD015]/30 bg-[#1a1d5a]">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-bold text-[#FFD015]">{playingVideo.title}</span>
                        <button
                          onClick={() => setPlayingVideo(null)}
                          className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                        >
                          <XCircle className="w-4 h-4 text-white/60" />
                        </button>
                      </div>
                      <div className="aspect-video rounded-xl overflow-hidden bg-black">
                        <iframe
                          width="100%"
                          height="100%"
                          src={`https://www.youtube.com/embed/${playingVideo.videoId}?autoplay=1`}
                          title={playingVideo.title}
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="w-full h-full"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Videos List with Drag and Drop */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <GripVertical className="w-4 h-4 text-white/40" />
                  <span className="text-xs text-white/40">اسحب لإعادة الترتيب</span>
                </div>

                <DragDropContext onDragEnd={handleDragEnd}>
                  <Droppable droppableId="videos-list">
                    {(provided) => (
                      <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-3">
                        {videos.length === 0 ? (
                          <div className="text-center py-12 text-white/30 text-sm">
                            <Play className="w-8 h-8 mx-auto mb-3 opacity-30" />
                            <p>لا توجد فيديوهات مضافة بعد</p>
                            <p className="text-xs mt-1">أضف أول فيديو من النموذج أعلاه</p>
                          </div>
                        ) : (
                          videos.map((video, index) => (
                            <Draggable key={video.id} draggableId={video.id} index={index}>
                              {(provided, snapshot) => (
                                <motion.div
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  animate={snapshot.isDragging ? { scale: 1.02, boxShadow: "0 10px 40px rgba(0,0,0,0.4)" } : {}}
                                  transition={{ duration: 0.15 }}
                                  className={`flex items-center gap-3 p-4 rounded-xl border transition-all duration-200 ${
                                    snapshot.isDragging
                                      ? "bg-[#222590] border-[#FFD015]/50 shadow-xl"
                                      : editingVideo?.id === video.id
                                      ? "bg-[#FFD015]/5 border-[#FFD015]/30"
                                      : "bg-white/5 border-white/10 hover:border-[#FFD015]/20"
                                  }`}
                                >
                                  {/* Drag Handle */}
                                  <div
                                    {...provided.dragHandleProps}
                                    className="cursor-grab active:cursor-grabbing p-1 text-white/30 hover:text-white/60 transition-colors"
                                  >
                                    <GripVertical className="w-5 h-5" />
                                  </div>

                                  {/* Thumbnail / Play */}
                                  <button
                                    onClick={() => setPlayingVideo(playingVideo?.id === video.id ? null : video)}
                                    className="relative w-24 h-16 rounded-lg overflow-hidden bg-black shrink-0 group cursor-pointer"
                                  >
                                    <img
                                      src={`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`}
                                      alt={video.title}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        e.currentTarget.src = `https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`;
                                      }}
                                    />
                                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/50 transition-colors">
                                      <MonitorPlay className={`w-6 h-6 ${playingVideo?.id === video.id ? "text-red-500" : "text-white"}`} />
                                    </div>
                                  </button>

                                  {/* Info */}
                                  <div className="flex-1 min-w-0">
                                    <h4 className="text-sm font-bold text-white truncate">{video.title}</h4>
                                    {video.description && (
                                      <p className="text-xs text-white/40 truncate mt-0.5">{video.description}</p>
                                    )}
                                    <p className="text-[10px] text-white/30 mt-1">
                                      {new Date(video.createdAt).toLocaleDateString("ar-IQ")}
                                    </p>
                                  </div>

                                  {/* Actions */}
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      onClick={() => handleStartEditVideo(video)}
                                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                                        editingVideo?.id === video.id
                                          ? "bg-[#FFD015]/20 border border-[#FFD015]/30"
                                          : "bg-white/5 border border-white/10 hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30"
                                      }`}
                                      title="تعديل"
                                    >
                                      <Edit3 className={`w-4 h-4 ${editingVideo?.id === video.id ? "text-[#FFD015]" : "text-white/40"}`} />
                                    </button>
                                    <button
                                      onClick={() => setPlayingVideo(playingVideo?.id === video.id ? null : video)}
                                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                                        playingVideo?.id === video.id
                                          ? "bg-red-500/20 border border-red-500/30"
                                          : "bg-white/5 border border-white/10 hover:bg-green-500/20 hover:border-green-500/30"
                                      }`}
                                      title="تشغيل داخل الموقع"
                                    >
                                      {playingVideo?.id === video.id ? (
                                        <XCircle className="w-4 h-4 text-red-400" />
                                      ) : (
                                        <Play className="w-4 h-4 text-green-400" />
                                      )}
                                    </button>
                                    <a
                                      href={video.youtubeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                      title="فتح في يوتيوب"
                                    >
                                      <Youtube className="w-4 h-4 text-red-500" />
                                    </a>
                                    <button
                                      onClick={() => handleDeleteVideo(video.id)}
                                      className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                      title="حذف"
                                    >
                                      <Trash2 className="w-4 h-4 text-white/40 hover:text-red-400" />
                                    </button>
                                  </div>
                                </motion.div>
                              )}
                            </Draggable>
                          ))
                        )}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </DragDropContext>
              </div>
            </motion.div>
          ) : activeTab === "reels" ? (
            /* Reels Tab */
            <motion.div
              key="reels"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Add/Edit Reel Form */}
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  {editingReel ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editingReel ? "تعديل الريل" : "إضافة ريل جديد"}
                </h3>
                <p className="text-xs text-white/40 mb-4">يدعم القسم روابط من يوتيوب (Shorts) وتيك توك وانستغرام — تُحدَّد المنصة تلقائيًا من الرابط</p>

                <div className="space-y-4">
                  <div className="relative">
                    <Link2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      placeholder="رابط الريل (TikTok / Instagram / YouTube Shorts)..."
                      value={editingReel ? editingReel.url : newReelUrl}
                      onChange={(e) => {
                        if (editingReel) {
                          setEditingReel({ ...editingReel, url: e.target.value });
                        } else {
                          setNewReelUrl(e.target.value);
                        }
                      }}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                      dir="ltr"
                    />
                  </div>

                  <Input
                    placeholder="عنوان الريل"
                    value={editingReel ? editingReel.title : newReelTitle}
                    onChange={(e) => {
                      if (editingReel) {
                        setEditingReel({ ...editingReel, title: e.target.value });
                      } else {
                        setNewReelTitle(e.target.value);
                      }
                    }}
                    className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                  />

                  <Textarea
                    placeholder="وصف الريل (اختياري)"
                    value={editingReel ? editingReel.description ?? "" : newReelDescription}
                    onChange={(e) => {
                      if (editingReel) {
                        setEditingReel({ ...editingReel, description: e.target.value });
                      } else {
                        setNewReelDescription(e.target.value);
                      }
                    }}
                    className="min-h-[80px] bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl resize-none"
                  />

                  <div className="flex gap-3">
                    {editingReel ? (
                      <>
                        <Button
                          onClick={handleSaveEditReel}
                          className="flex-1 h-12 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl"
                        >
                          <Save className="w-4 h-4 ml-2" />
                          حفظ التعديل
                        </Button>
                        <Button
                          onClick={() => setEditingReel(null)}
                          variant="outline"
                          className="h-12 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                        >
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button
                        onClick={handleAddReel}
                        className="flex-1 h-12 bg-[#222590] hover:bg-[#1a1d5a] text-white font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] shadow-lg shadow-[#222590]/20"
                      >
                        <Plus className="w-4 h-4 ml-2" />
                        إضافة الريل
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Playing Reel */}
              <AnimatePresence>
                {playingReel && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl p-4 border border-[#FFD015]/30 bg-[#1a1d5a]">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-bold text-[#FFD015]">{playingReel.title}</span>
                        <button
                          onClick={() => setPlayingReel(null)}
                          className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                        >
                          <XCircle className="w-4 h-4 text-white/60" />
                        </button>
                      </div>
                      <div className="max-w-sm mx-auto aspect-[9/16] rounded-xl overflow-hidden bg-black">
                        <ReelPlayer url={playingReel.url} platform={playingReel.platform} />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Reels List */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Film className="w-4 h-4 text-white/40" />
                  <span className="text-xs text-white/40">اسحب البطاقة لإعادة ترتيب ظهور الريلزات في الصفحة الرئيسية</span>
                </div>

                {reels.length === 0 ? (
                  <div className="text-center py-12 text-white/30 text-sm">
                    <Film className="w-8 h-8 mx-auto mb-3 opacity-30" />
                    <p>لا توجد ريلزات مضافة بعد</p>
                    <p className="text-xs mt-1">أضف أول ريل من النموذج أعلاه</p>
                  </div>
                ) : (
                  <DragDropContext onDragEnd={handleReelDragEnd}>
                    <Droppable droppableId="reels-grid" type="reel">
                      {(provided) => (
                        <div {...provided.droppableProps} ref={provided.innerRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {reels.map((reel, index) => {
                            const { embedUrl } = resolveReelEmbed(reel.url, reel.platform ?? detectReelPlatform(reel.url));
                            return (
                              <Draggable key={reel.id} draggableId={`reel-${reel.id}`} index={index}>
                                {(provided, snapshot) => (
                                  <motion.div
                                    ref={provided.innerRef}
                                    {...provided.draggableProps}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={snapshot.isDragging ? { scale: 1.02, boxShadow: "0 10px 40px rgba(0,0,0,0.4)" } : { opacity: 1, y: 0 }}
                                    transition={{ duration: 0.2 }}
                                    className={`rounded-xl border p-3 transition-all duration-200 ${
                                      snapshot.isDragging
                                        ? "bg-[#222590] border-[#FFD015]/50 shadow-xl"
                                        : editingReel?.id === reel.id
                                        ? "bg-[#FFD015]/5 border-[#FFD015]/30"
                                        : "bg-white/5 border-white/10 hover:border-[#FFD015]/20"
                                    }`}
                                  >
                                    {/* Header row: drag handle + click counter */}
                                    <div className="flex items-center gap-2 mb-2">
                                      <div
                                        {...provided.dragHandleProps}
                                        className="cursor-grab active:cursor-grabbing p-1 rounded-md text-white/30 hover:text-white/60 hover:bg-white/5 transition-colors"
                                        title="اسحب لإعادة الترتيب"
                                      >
                                        <GripVertical className="w-4 h-4" />
                                      </div>
                                      <div className="flex-1 min-w-0" />
                                      <button
                                        onClick={() => handleResetReelClicks(reel)}
                                        disabled={reelResetClicks.isPending}
                                        className="text-[10px] text-white/30 hover:text-white/60 transition-colors disabled:opacity-50"
                                        title="إعادة تعيين العداد"
                                      >
                                        إعادة تعيين
                                      </button>
                                      <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2 py-0.5">
                                        <Activity className="w-3 h-3 text-[#FFD015]/70" />
                                        <span className="text-[10px] font-bold text-white/70">{reel.clickCount}</span>
                                      </span>
                                    </div>
                          <button
                            onClick={() => setPlayingReel(playingReel?.id === reel.id ? null : reel)}
                            className="relative w-full aspect-[9/16] rounded-lg overflow-hidden bg-black group"
                          >
                            {embedUrl ? (
                              <iframe
                                src={embedUrl}
                                title={reel.title}
                                className="w-full h-full"
                                frameBorder="0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-white/30">
                                <MonitorPlay className="w-8 h-8 mb-2" />
                                <p className="text-xs">المعاينة غير متاحة</p>
                              </div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <p className="text-[10px] text-white font-bold truncate">{reel.title}</p>
                            </div>
                            <ReelPlatformBadge url={reel.url} platform={reel.platform} />
                          </button>
                                    <div className="mt-2 flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <h4 className="text-sm font-bold text-white truncate">{reel.title}</h4>
                              <p className="text-[10px] text-white/30 mt-0.5 flex items-center gap-1">
                                {reel.platform === "tiktok" ? <Music className="w-3 h-3" /> : reel.platform === "instagram" ? <Instagram className="w-3 h-3" /> : <Youtube className="w-3 h-3" />}
                                {reelPlatformLabel(reel.platform)}
                                <span className="mx-1">·</span>
                                {new Date(reel.createdAt).toLocaleDateString("ar-IQ")}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => handleStartEditReel(reel)}
                                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                  editingReel?.id === reel.id
                                    ? "bg-[#FFD015]/20 border border-[#FFD015]/30"
                                    : "bg-white/5 border border-white/10 hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30"
                                }`}
                                title="تعديل"
                              >
                                <Edit3 className={`w-3.5 h-3.5 ${editingReel?.id === reel.id ? "text-[#FFD015]" : "text-white/40"}`} />
                              </button>
                              <a
                                href={reel.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                title="فتح الرابط الأصلي"
                              >
                                <Link2 className="w-3.5 h-3.5 text-white/40" />
                              </a>
                              <button
                                onClick={() => handleDeleteReel(reel.id)}
                                className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                title="حذف"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-white/40 hover:text-red-400" />
                              </button>
                            </div>
                          </div>
                                </motion.div>
                                )}
                              </Draggable>
                            );
                          })}
                          {provided.placeholder}
                        </div>
                      )}
                    </Droppable>
                  </DragDropContext>
                )}
              </div>
            </motion.div>
          ) : activeTab === "news" ? (
            /* News Tab */
            <motion.div
              key="news"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              <div className="bg-white/5 rounded-2xl border border-white/10 p-6 mb-8">
                <h3 className="text-white font-bold text-lg mb-4 flex items-center gap-2">
                  {editingNews ? <Edit3 className="w-5 h-5 text-[#FFD015]" /> : <Newspaper className="w-5 h-5 text-[#FFD015]" />}
                  {editingNews ? "تعديل الخبر" : "نشر خبر جديد"}
                </h3>

                {/* قوالب أخبار جاهزة للبدء السريع */}
                <div className="mb-4">
                  <p className="text-xs text-white/60 mb-2 flex items-center gap-1.5">
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    قالب جاهز (يملأ الحقول تلقائياً):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {NEWS_TEMPLATES.map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => {
                          if (editingNews) return;
                          setNewNewsContentType(t.contentType);
                          setNewNewsInfographic(t.isInfographic);
                          if (t.description) setNewNewsDescription(t.description);
                          if (t.infographicLead) setNewNewsInfographicLead(t.infographicLead);
                        }}
                        disabled={!!editingNews}
                        className="px-3 h-9 rounded-lg border border-white/15 bg-white/5 text-xs text-white/70 hover:border-[#FFD015]/40 hover:bg-[#FFD015]/10 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="text-xs text-white/60 mb-1 block">عنوان الخبر</label>
                    <Input
                      value={editingNews ? editingNews.title : newNewsTitle}
                      onChange={(e) => {
                        if (editingNews) {
                          setEditingNews({ ...editingNews, title: e.target.value });
                        } else {
                          setNewNewsTitle(e.target.value);
                        }
                      }}
                      placeholder="عنوان الخبر"
                      className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-white/60">نوع الخبر</label>
                    <select
                      value={editingNews ? editingNews.contentType : newNewsContentType}
                      onChange={(e) => {
                        const contentType = e.target.value as AdminNews["contentType"];
                        if (editingNews) setEditingNews({ ...editingNews, contentType });
                        else setNewNewsContentType(contentType);
                      }}
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#151842] px-3 text-sm text-white outline-none focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20"
                    >
                      <option value="خبر">خبر</option>
                      <option value="عاجل">خبر عاجل</option>
                      <option value="تحديث">تحديث</option>
                      <option value="تقرير">تقرير</option>
                      <option value="مقابلة">مقابلة</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-white/60">القسم التحريري</label>
                    <select
                      value={editingNews ? editingNews.category : newNewsCategory}
                      onChange={(e) => {
                        if (editingNews) setEditingNews({ ...editingNews, category: e.target.value });
                        else setNewNewsCategory(e.target.value);
                      }}
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#151842] px-3 text-sm text-white outline-none focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20"
                    >
                      <option value="أخبار">أخبار</option>
                      {(serverCategories ?? []).filter((category) => category !== "أخبار").map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </div>

                </div>

                <div className="mb-4">
                  <label className="text-xs text-white/60 mb-1 block">وصف الخبر</label>
                  <Textarea
                    value={editingNews ? editingNews.description : newNewsDescription}
                    onChange={(e) => {
                      if (editingNews) {
                        setEditingNews({ ...editingNews, description: e.target.value });
                      } else {
                        setNewNewsDescription(e.target.value);
                      }
                    }}
                    placeholder="وصف الخبر..."
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl min-h-[80px]"
                  />
                </div>

                <div className="mb-4">
                  <label className="text-xs text-white/60 mb-1 block">صورة الخبر (رفع مباشر)</label>
                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center gap-2 cursor-pointer bg-white/5 border border-dashed border-white/20 rounded-xl px-4 h-11 hover:border-[#FFD015]/40 hover:bg-white/[0.07] transition-colors">
                      <ImageIcon className="w-4 h-4 text-white/40" />
                      <span className="text-xs text-white/50">
                        {newsUploadImage.isPending ? "جاري الرفع..." : "اضغط لاختيار صورة من الجهاز (الحد الأقصى 4 ميغابايت)"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={newsUploadImage.isPending}
                        onChange={(e) => {
                          handleImageUpload(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {(editingNews?.imageUrl || newNewsImageUrl) && (
                      <img
                        src={editingNews?.imageUrl || newNewsImageUrl}
                        alt="معاينة"
                        className="w-16 h-10 object-cover rounded-lg border border-white/10"
                      />
                    )}
                  </div>
                  <label className="text-[10px] text-white/40 mt-1 block">أو أدخل رابط صورة خارجي:</label>
                  <div className="relative mt-1">
                    <ImageIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                    <Input
                      value={editingNews ? editingNews.imageUrl : newNewsImageUrl}
                      onChange={(e) => {
                        if (editingNews) {
                          setEditingNews({ ...editingNews, imageUrl: e.target.value });
                        } else {
                          setNewNewsImageUrl(e.target.value);
                        }
                      }}
                      placeholder="https://example.com/image.jpg"
                      className="bg-white/5 border-white/10 text-white placeholder:text-white/30 pr-10 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="text-xs text-white/60 mb-1 block">معرض الصور المرافق</label>
                  <Textarea
                    value={editingNews ? editingNews.mediaItemsText : newNewsMediaItemsText}
                    onChange={(e) => {
                      if (editingNews) setEditingNews({ ...editingNews, mediaItemsText: e.target.value });
                      else setNewNewsMediaItemsText(e.target.value);
                    }}
                    placeholder={"كل سطر: رابط الصورة | تعليق مختصر اختياري\nhttps://example.com/event-1.jpg | لقطة من موقع الحدث"}
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl min-h-[92px]"
                  />
                  <p className="text-[10px] text-white/40 mt-1">حتى 12 صورة. ستظهر كمعرض قابل للتصفح داخل صفحة الخبر فقط.</p>
                </div>

                <div className="mb-4">
                  <label className="text-xs text-white/60 mb-1 block">المحتوى الكامل للخبر (يظهر في الصفحة التفصيلية)</label>
                  <Textarea
                    value={editingNews ? editingNews.fullContent : newNewsFullContent}
                    onChange={(e) => {
                      if (editingNews) {
                        setEditingNews({ ...editingNews, fullContent: e.target.value });
                      } else {
                        setNewNewsFullContent(e.target.value);
                      }
                    }}
                      placeholder="اكتب هنا نص الخبر الكامل... سيظهر للزوار عند الضغط على الخبر"
                      className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl min-h-[140px]"
                    />
                </div>

                {/* جدولة النشر */}
                <div className="mb-4">
                  <p className="text-xs text-white/60 mb-2 flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5" />
                    جدولة النشر (اختياري — يُنشر الخبر تلقائياً في الموعد المحدد):
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="datetime-local"
                      value={(editingNews ? editingNews.scheduledPublishAt : newNewsScheduledAt) ?? ""}
                      min={new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 16)}
                      onChange={(e) => {
                        const val = e.target.value || null;
                        if (editingNews) {
                          setEditingNews({ ...editingNews, scheduledPublishAt: val });
                        } else {
                          setNewNewsScheduledAt(val);
                        }
                      }}
                      className="h-11 rounded-xl border border-white/10 bg-[#151842] px-3 text-sm text-white outline-none focus:border-[#FFD015]/60 focus:ring-2 focus:ring-[#FFD015]/20 [color-scheme:dark]"
                    />
                    {((editingNews ? editingNews.scheduledPublishAt : newNewsScheduledAt) ?? null) && (
                      <span className="text-[11px] text-white/50 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        بتوقيت بغداد
                      </span>
                    )}
                    {(editingNews ? editingNews.scheduledPublishAt : newNewsScheduledAt) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (editingNews) setEditingNews({ ...editingNews, scheduledPublishAt: null });
                          else setNewNewsScheduledAt(null);
                          toast.info("تم إلغاء موعد النشر المجدول");
                        }}
                        className="px-3 h-9 rounded-lg border border-red-400/30 bg-red-500/10 text-xs text-red-300 hover:bg-red-500/20 transition-colors"
                      >
                        إلغاء الجدولة
                      </button>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-3 mb-4 cursor-pointer select-none">
                  <Switch
                    checked={editingNews ? editingNews.isInfographic : newNewsInfographic}
                    onCheckedChange={(v) => {
                      if (editingNews) {
                        setEditingNews({ ...editingNews, isInfographic: v });
                      } else {
                        setNewNewsInfographic(v);
                      }
                    }}
                  />
                  <div>
                    <span className="text-sm text-white font-semibold block">إنفوجرافيك</span>
                    <span className="text-[11px] text-white/40 block mt-0.5">
                      تمييز الخبر كإنفوجرافيك ليظهر في قسم الإنفوجرافيك المخصص للأخبار المهمة
                    </span>
                  </div>
                </label>

                {(editingNews ? editingNews.isInfographic : newNewsInfographic) && (
                  <div className="mb-4 space-y-3 rounded-2xl border border-[#FFD015]/25 bg-[#FFD015]/[0.06] p-4">
                    <div>
                      <p className="text-sm font-bold text-[#FFD015]">قالب الإنفوجرافيك التحريري</p>
                      <p className="mt-1 text-[11px] text-white/50">أضف خلاصة وحقائق موثقة لتظهر في بطاقة موحّدة قابلة للقراءة والمشاركة.</p>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-white/60">الخلاصة التحريرية</label>
                      <Input
                        value={editingNews ? editingNews.infographicLead : newNewsInfographicLead}
                        onChange={(e) => {
                          if (editingNews) setEditingNews({ ...editingNews, infographicLead: e.target.value });
                          else setNewNewsInfographicLead(e.target.value);
                        }}
                        maxLength={320}
                        placeholder="خلاصة قصيرة تشرح لماذا تهم هذه البيانات"
                        className="rounded-xl border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:border-[#FFD015]/50"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-white/60">الحقائق المعروضة</label>
                      <Textarea
                        value={editingNews ? editingNews.infographicFactsText : newNewsInfographicFactsText}
                        onChange={(e) => {
                          if (editingNews) setEditingNews({ ...editingNews, infographicFactsText: e.target.value });
                          else setNewNewsInfographicFactsText(e.target.value);
                        }}
                        placeholder={"كل سطر: العنوان | القيمة\nالمحافظات المشمولة | 12\nمدة التنفيذ | 90 يومًا"}
                        className="min-h-[96px] rounded-xl border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:border-[#FFD015]/50"
                      />
                      <p className="mt-1 text-[10px] text-white/40">حتى 8 حقائق؛ راجع القيم والمصدر قبل النشر لضمان الدقة التحريرية.</p>
                    </div>
                  </div>
                )}

              <div className="mb-4 rounded-2xl border border-[#222590]/30 bg-[#222590]/10 p-4">
                <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#FFD015]" />
                      استطلاع رأي داخل الخبر (اختياري)
                    </p>
                    <span className="text-[10px] text-white/40">سؤال واحد نشط لكل خبر</span>
                  </div>
                  <input
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="مثال: هل تؤيد هذا القرار؟"
                    maxLength={160}
                    className="w-full h-11 mb-2 rounded-xl border border-white/10 bg-[#151842] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#FFD015]/60"
                  />
                  <div className="space-y-2">
                    {pollOptions.map((opt, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <input
                          value={opt}
                          onChange={(e) => setPollOptions((prev) => prev.map((o, i) => (i === index ? e.target.value : o)))}
                          placeholder={`الخيار ${index + 1}`}
                          maxLength={80}
                          className="flex-1 h-10 rounded-xl border border-white/10 bg-[#151842] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#FFD015]/60"
                        />
                        <button
                          type="button"
                          onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== index))}
                          disabled={pollOptions.length <= 2}
                          aria-label={`حذف الخيار ${index + 1}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    {pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ""])}
                        className="px-3 h-9 rounded-lg border border-white/20 bg-white/5 text-xs text-white/70 hover:bg-white/10 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 ml-1 inline" />
                        إضافة خيار
                      </button>
                    )}
                    {(existingPoll || pollQuestion.trim() || pollOptions.some((o) => o.trim())) && (
                      <button
                        type="button"
                        onClick={() => {
                          const newsId = Number(editingNews ? editingNews.id : lastCreatedNewsId);
                          const question = pollQuestion.trim();
                          const options = pollOptions.map((o) => ({ label: o.trim() })).filter((o) => o.label.length > 0);
                          if (!question || options.length < 2) {
                            toast.error("أدخل سؤال الاستطلاع وخيارين على الأقل");
                            return;
                          }
                          upsertPollMut.mutate(
                            { newsId, question, options, pollId: existingPoll?.id ?? null },
                            {
                              onSuccess: () => {
                                toast.success("تم حفظ استطلاع الرأي");
                                utils.admin.newsPolls.list.invalidate({ newsId });
                              },
                              onError: () => toast.error("تعذر حفظ الاستطلاع"),
                            },
                          );
                        }}
                        disabled={upsertPollMut.isPending}
                        className="px-3 h-9 rounded-lg border border-[#FFD015]/40 bg-[#FFD015]/10 text-xs font-bold text-[#FFD015] hover:bg-[#FFD015]/20 transition-colors"
                      >
                        {upsertPollMut.isPending ? "جاري الحفظ..." : existingPoll ? "تحديث الاستطلاع" : "حفظ الاستطلاع"}
                      </button>
                    )}
                  </div>
                  {(existingPolls ?? []).filter((p) => !existingPoll || p.id !== existingPoll.id).length > 0 && (
                    <p className="mt-3 text-[10px] text-white/40">استطلاعات سابقة (غير نشطة): {(existingPolls ?? []).filter((p) => !existingPoll || p.id !== existingPoll.id).length}</p>
                  )}
              </div>

                <div className="flex gap-3">
                  {editingNews ? (
                    <>
                      <Button
                        onClick={handleSaveEditNews}
                        className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold px-6 min-h-11 rounded-xl"
                      >
                        <Save className="w-4 h-4 ml-2" />
                        حفظ التعديل
                      </Button>
                      <Button
                        onClick={() => {
                          setEditingNews(null);
                          setLastCreatedNewsId(null);
                          setPollQuestion("");
                          setPollOptions(["", "", ""]);
                        }}
                        variant="outline"
                        className="border-white/20 text-white/60 hover:bg-white/5 px-6 h-10 rounded-xl"
                      >
                        إلغاء
                      </Button>
                    </>
                  ) : (
                    <Button
                      onClick={handleAddNews}
                      className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold px-6 h-10 rounded-xl"
                    >
                      <Plus className="w-4 h-4 ml-2" />
                      نشر الخبر
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const currentTitle = editingNews ? editingNews.title : newNewsTitle;
                      setSaveTemplateName(currentTitle.trim() || "قالب جديد");
                      setSaveTemplateOpen(true);
                    }}
                    disabled={adminTemplatesCreate.isPending}
                    className="border-[#FFD015]/30 text-[#FFD015] hover:bg-[#FFD015]/10 px-4 h-10 rounded-xl"
                  >
                    <Bookmark className="w-4 h-4 ml-2" />
                    حفظ كقالب مخصص
                  </Button>
                </div>

                {/* قوالب مخصصة محفوظة */}
                {(customTemplates ?? []).length > 0 && (
                  <div className="mt-5">
                    <p className="text-xs text-white/60 mb-2 flex items-center gap-1.5">
                      <Bookmark className="w-3.5 h-3.5 text-[#FFD015]" />
                      قوالبك المخصصة (يملأ كل الحقول): {(customTemplates ?? []).length}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(customTemplates ?? []).map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFD015]/30 bg-[#FFD015]/10 px-2.5 h-8"
                        >
                          <button
                            type="button"
                            onClick={() => fillFromCustomTemplate(t)}
                            className="text-xs text-[#FFD015] hover:text-white transition-colors"
                          >
                            {t.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`حذف القالب «${t.name}»؟`)) {
                                adminTemplatesRemove.mutate({ id: t.id });
                              }
                            }}
                            disabled={adminTemplatesRemove.isPending}
                            aria-label={`حذف قالب ${t.name}`}
                            className="text-white/40 hover:text-red-400 disabled:opacity-40 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* حفظ قالب مخصص dialog */}
              <Dialog open={saveTemplateOpen} onOpenChange={setSaveTemplateOpen}>
                <DialogContent dir="rtl" className="bg-[#151842] border-white/10 text-white">
                  <DialogHeader>
                    <DialogTitle>حفظ النموذج الحالي كقالب مخصص</DialogTitle>
                    <DialogDescription className="text-white/60">
                      سيُحفظ العنوان والوصف والصورة والقسم والنوع وحقول الإنفوجرافيك الحالية لاستخدامها لاحقاً بضغطة واحدة.
                    </DialogDescription>
                  </DialogHeader>
                  <div>
                    <label className="text-xs text-white/60 mb-1 block">اسم القالب</label>
                    <Input
                      value={saveTemplateName}
                      onChange={(e) => setSaveTemplateName(e.target.value)}
                      placeholder="مثال: تغطية اجتماعات البرلمان"
                      className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                  <DialogFooter className="gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setSaveTemplateOpen(false)}
                      className="border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                    >
                      إلغاء
                    </Button>
                    <Button
                      onClick={() => {
                        const name = saveTemplateName.trim();
                        if (!name) {
                          toast.error("أدخل اسماً للقالب");
                          return;
                        }
                        adminTemplatesCreate.mutate({
                          name,
                          title: newNewsTitle || "خبر جديد",
                          ...(newNewsDescription ? { description: newNewsDescription } : {}),
                          ...(newNewsImageUrl ? { imageUrl: newNewsImageUrl } : {}),
                          ...(newNewsCategory ? { category: newNewsCategory } : {}),
                          contentType: newNewsContentType,
                          isInfographic: newNewsInfographic,
                          ...(newNewsInfographicLead ? { infographicLead: newNewsInfographicLead } : {}),
                          ...((() => { const f = newNewsInfographicFactsText ? parseInfographicFacts(newNewsInfographicFactsText) : null; return f && f.length > 0 ? { infographicFacts: f } : {}; })()),
                        });
                        toast.success(`تم حفظ القالب «${name}»`);
                      }}
                      disabled={adminTemplatesCreate.isPending || !saveTemplateName.trim()}
                      className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold rounded-xl"
                    >
                      {adminTemplatesCreate.isPending ? "جاري الحفظ..." : "حفظ القالب"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* News List */}
              {news.length > 0 ? (
                <div className="space-y-3">
                  {news.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`bg-white/5 rounded-xl border p-4 flex items-start gap-4 ${
                        editingNews?.id === item.id ? "border-[#FFD015]/30" : "border-white/10"
                      }`}
                    >
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-24 h-16 object-cover rounded-lg border border-white/10"
                        />
                      )}
                      <div className="flex-1">
                        <h4 className="text-white font-bold text-sm mb-1">{item.title}</h4>
                        {item.description && (
                          <p className="text-white/50 text-xs line-clamp-2">{item.description}</p>
                        )}
                        <div className="flex items-center gap-3 mt-2">
                          <span className="text-[10px] text-white/30">
                            {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
                          </span>
                          {item.scheduledPublishAt ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FFD015]/15 border border-[#FFD015]/40 text-[#FFD015] flex items-center gap-1">
                              <CalendarClock className="w-3 h-3" />
                              مجدول: {formatBaghdadTime(item.scheduledPublishAt) ?? ""}
                              <span className="mr-1 opacity-80">(متبقي {formatTimeUntil(item.scheduledPublishAt)})</span>
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              منشور فورًا
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.scheduledPublishAt && (
                          <button
                            onClick={() => {
                              newsUpdate.mutate(
                                { id: Number(item.id), scheduledPublishAt: null },
                                {
                                  onSuccess: () => {
                                    if (editingNews?.id === item.id) {
                                      setEditingNews({ ...editingNews, scheduledPublishAt: null });
                                    }
                                    toast.success("تم إلغاء الجدولة — الخبر منشور الآن لجميع الزوار");
                                  },
                                },
                              );
                            }}
                            disabled={newsUpdate.isPending}
                            className="px-3 h-8 rounded-lg border border-emerald-400/30 bg-emerald-500/10 text-[10px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
                            title="إلغاء الجدولة ونشر الخبر فورًا"
                          >
                            نشر الآن
                          </button>
                        )}
                        <button
                          onClick={() => handleStartEditNews(item)}
                          className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30 transition-colors"
                          title="تعديل"
                        >
                          <Edit3 className="w-4 h-4 text-white/40" />
                        </button>
                        <button
                          onClick={() => handleDeleteNews(item.id)}
                          className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4 text-white/40 hover:text-red-400" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-white/30">
                  <Newspaper className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p className="text-sm">لا توجد أخبار منشورة بعد</p>
                </div>
              )}
            </motion.div>
          ) : activeTab === "academy" ? (
            <motion.div
              key="academy"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <p className="text-xs text-white/40">
                أكاديمية صناع المحتوى: أضف الكورسات التعليمية مع قائمة دروسها، وحدّد الدرس الموصى به لكل كورس. تُعرض الدروس في الصفحة الرئيسية وصفحة الأكاديمية وتشغَّل داخل الموقع.
              </p>

              {/* Add/Edit Course Form */}
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  {editingCourse ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editingCourse ? "تعديل الكورس" : "إضافة كورس جديد"}
                </h3>
                <div className="space-y-4">
                  <Input
                    placeholder="اسم الكورس (مثال: أساسيات صناعة المحتوى)"
                    value={editingCourse ? editingCourse.title : newCourseTitle}
                    onChange={(e) => {
                      if (editingCourse) {
                        setEditingCourse({ ...editingCourse, title: e.target.value });
                      } else {
                        setNewCourseTitle(e.target.value);
                      }
                    }}
                    className="h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                  />
                  <Textarea
                    placeholder="وصف الكورس (اختياري)"
                    value={editingCourse ? editingCourse.description : newCourseDescription}
                    onChange={(e) => {
                      if (editingCourse) {
                        setEditingCourse({ ...editingCourse, description: e.target.value });
                      } else {
                        setNewCourseDescription(e.target.value);
                      }
                    }}
                    className="min-h-[80px] bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl resize-none"
                  />
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleCourseImageUpload(e.target.files?.[0])}
                      className="hidden"
                      id="course-image-upload"
                    />
                    <Button
                      asChild
                      variant="outline"
                      className="h-12 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                    >
                      <label htmlFor="course-image-upload" className="cursor-pointer flex items-center gap-2 w-full justify-center">
                        <ImageIcon className="w-4 h-4" />
                        رفع صورة الكورس
                      </label>
                    </Button>
                    <Input
                      placeholder="أو رابط صورة خارجي (اختياري)"
                      value={editingCourse ? editingCourse.imageUrl : newCourseImageUrl}
                      onChange={(e) => {
                        if (editingCourse) {
                          setEditingCourse({ ...editingCourse, imageUrl: e.target.value });
                        } else {
                          setNewCourseImageUrl(e.target.value);
                        }
                      }}
                      className="h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>
                  <div className="flex gap-3">
                    {editingCourse ? (
                      <>
                        <Button onClick={handleSaveEditCourse} className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold px-6 h-10 rounded-xl">
                          <Save className="w-4 h-4 ml-2" />
                          حفظ التعديل
                        </Button>
                        <Button onClick={() => setEditingCourse(null)} variant="outline" className="border-white/20 text-white/60 hover:bg-white/5 px-6 h-10 rounded-xl">
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button onClick={handleAddCourse} className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold px-6 h-10 rounded-xl">
                        <Plus className="w-4 h-4 ml-2" />
                        إضافة الكورس
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Courses list */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-white/70 flex items-center gap-2">
                  <Video className="w-4 h-4 text-[#FFD015]" />
                  الكورسات الموجودة
                </h3>
                {academyData.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-white/40 text-sm">لم يتم إضافة أي كورس بعد</div>
                ) : (
                  <DragDropContext onDragEnd={(r: DropResult) => {
                    if (!r.destination) return;
                    const ordered = [...academyData];
                    const [moved] = ordered.splice(r.source.index, 1);
                    ordered.splice(r.destination.index, 0, moved);
                    setAcademyData(ordered);
                    academyReorder.mutate({ idOrder: ordered.map((c) => Number(c.id)) });
                  }}>
                    <Droppable droppableId="courses">
                      {(provided) => (
                        <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-4">
                          {academyData.map((course, idx) => {
                            const lessons = lessonsByCourse[course.id] ?? [];
                            return (
                              <Draggable key={course.id} draggableId={`course-${course.id}`} index={idx}>
                                {(provided) => (
                                  <div ref={provided.innerRef} {...provided.draggableProps} className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
                                    <div className="flex items-center gap-3">
                                      <div {...provided.dragHandleProps} className="cursor-grab text-white/30 hover:text-[#FFD015]">
                                        <GripVertical className="w-5 h-5" />
                                      </div>
                                      {course.imageUrl ? (
                                        <img src={course.imageUrl} alt={course.title} className="w-14 h-14 object-cover rounded-xl border border-white/10" />
                                      ) : (
                                        <div className="w-14 h-14 rounded-xl bg-[#222590]/40 flex items-center justify-center">
                                          <GraduationCap className="w-7 h-7 text-[#FFD015]/70" />
                                        </div>
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-white text-sm truncate">{course.title}</h4>
                                        <p className="text-[11px] text-white/40 line-clamp-1">{course.description || "بدون وصف"}</p>
                                        <p className="text-[11px] text-[#FFD015]/70 mt-0.5">{lessons.length} درس</p>
                                      </div>
                                      <button
                                        onClick={() => setEditingCourse(course)}
                                        className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                                        title="تعديل"
                                      >
                                        <Edit3 className="w-3.5 h-3.5 text-white/40" />
                                      </button>
                                      <button
                                        onClick={() => {
                                          if (confirm("هل أنت متأكد من حذف الكورس وكل دروسه؟")) {
                                            academyRemove.mutate({ id: Number(course.id) }, { onSuccess: () => toast.success("تم حذف الكورس") });
                                          }
                                        }}
                                        disabled={academyRemove.isPending}
                                        className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                        title="حذف"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-white/40" />
                                      </button>
                                    </div>
                                    <div className="border-t border-white/10 pt-4 space-y-3">
                                      <p className="text-xs text-[#FFD015] font-bold">دروس الكورس</p>
                                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        <Input
                                          placeholder="رابط يوتيوب الدرس"
                                          value={newLessonUrl === course.id ? tempLessonUrl : ""}
                                          onFocus={() => setNewLessonUrl(course.id)}
                                          onChange={(e) => setTempLessonUrl(e.target.value)}
                                          className="h-10 bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl"
                                        />
                                        <Input
                                          placeholder="عنوان الدرس"
                                          value={newLessonTitle === course.id ? tempLessonTitle : ""}
                                          onFocus={() => setNewLessonTitle(course.id)}
                                          onChange={(e) => setTempLessonTitle(e.target.value)}
                                          className="h-10 bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl"
                                        />
                                        <Button
                                          onClick={() => handleAddLesson(course.id)}
                                          className="h-10 bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold rounded-xl"
                                        >
                                          <Plus className="w-4 h-4 ml-2" />
                                          إضافة درس
                                        </Button>
                                      </div>
                                      {lessons.length > 0 ? (
                                        <DragDropContext
                                          onDragEnd={(r: DropResult) => {
                                            if (!r.destination) return;
                                            const ls = [...lessons];
                                            const [moved] = ls.splice(r.source.index, 1);
                                            ls.splice(r.destination.index, 0, moved);
                                            setLessonsByCourse({ ...lessonsByCourse, [course.id]: ls });
                                            lessonReorder.mutate({ courseId: Number(course.id), idOrder: ls.map((l) => Number(l.id)) }, { onError: () => toast.error("فشل حفظ الترتيب، أعد المحاولة") });
                                          }}
                                        >
                                          <Droppable droppableId={`lessons-${course.id}`}>
                                            {(provided) => (
                                              <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-2">
                                                {lessons.map((lesson, li) => (
                                                  <Draggable key={lesson.id} draggableId={`lesson-${lesson.id}`} index={li}>
                                                    {(provided) => (
                                                      <div ref={provided.innerRef} {...provided.draggableProps} className="flex items-center gap-2 bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2">
                                                        <div {...provided.dragHandleProps} className="cursor-grab text-white/30">
                                                          <GripVertical className="w-4 h-4" />
                                                        </div>
                                                        <Play className="w-4 h-4 text-[#FFD015]/60 shrink-0" />
                                                        <span className="text-xs text-white/80 flex-1 truncate">{lesson.title}</span>
                                                        <span className="text-[10px] text-white/30 flex items-center gap-1">
                                                          <Eye className="w-3 h-3" /> {lesson.viewCount ?? 0}
                                                        </span>
                                                        <button
                                                          onClick={() => academyRecommend.mutate({ courseId: Number(course.id), lessonId: course.recommendedLessonId === Number(lesson.id) ? null : Number(lesson.id) }, { onSuccess: () => toast.success("تم تحديث الدرس الموصى به") })}
                                                          className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${course.recommendedLessonId === Number(lesson.id) ? "bg-[#FFD015] text-[#0f1130]" : "bg-white/5 border border-white/10 hover:bg-white/10"}`}
                                                          title="الدرس الموصى به"
                                                        >
                                                          <Star className={`w-3 h-3 ${course.recommendedLessonId === Number(lesson.id) ? "fill-current" : "text-white/40"}`} />
                                                        </button>
                                                        <button
                                                          onClick={() => lessonRemove.mutate({ id: Number(lesson.id) }, { onSuccess: () => toast.success("تم حذف الدرس") })}
                                                          disabled={lessonRemove.isPending}
                                                          className="w-6 h-6 rounded bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                                                          title="حذف الدرس"
                                                        >
                                                          <Trash2 className="w-3 h-3 text-white/40" />
                                                        </button>
                                                      </div>
                                                    )}
                                                  </Draggable>
                                                ))}
                                                {provided.placeholder}
                                              </div>
                                            )}
                                          </Droppable>
                                        </DragDropContext>
                                      ) : (
                                        <p className="text-[11px] text-white/30">لا توجد دروس بعد</p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </Draggable>
                            );
                          })}
                          {provided.placeholder}
                        </div>
                      )}
                    </Droppable>
                  </DragDropContext>
                )}
                {academyStatsData && (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                    <h3 className="text-sm font-bold text-[#FFD015] mb-3 flex items-center gap-2"><Activity className="w-4 h-4" /> إحصائيات الأكاديمية</h3>
                    <div className="space-y-2">
                      {academyStatsData.coursesViews.map((c: { courseId: number; title: string; totalViews: number }) => (
                        <div key={c.courseId} className="flex items-center justify-between text-xs">
                          <span className="text-white/70">{c.title}</span>
                          <span className="text-[#FFD015] font-bold">{c.totalViews} مشاهدة</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ) : activeTab === "subs" ? (
            <motion.div
              key="subs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <p className="text-xs text-white/40">
                النماذج المرسلة من نموذج «شاركنا خبرًا أو شاهدًا» في الموقع. يمكنك مراجعة كل مشاركة وإرسالها يدويًا إلى تيليجرام @cplu_s ثم تعليمها كمُرسلة.
              </p>
              {submissionsData.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-white/40 text-sm">لا توجد مشاركات حتى الآن</div>
              ) : (
                <div className="space-y-3">
                  {submissionsData.map((s) => (
                    <div key={s.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2 text-[11px] text-white/40">
                          <Users className="w-3 h-3" />
                          {s.authorName || "مجهول"}
                          <span className="text-white/25">•</span>
                          <span>{new Date(Number(s.createdAt)).toLocaleString("ar-IQ")}</span>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${s.telegramSent === 1 ? "bg-green-500/20 text-green-300 border border-green-500/30" : "bg-yellow-500/15 text-yellow-300 border border-yellow-500/25"}`}>
                          {s.telegramSent === 1 ? "أُرسل إلى تيليجرام" : "لم يُرسل"}
                        </span>
                      </div>
                      <p className="text-sm text-white/90 whitespace-pre-wrap">{s.body}</p>
                      {s.contactInfo && <p className="text-xs text-white/50 mt-2">بيانات التواصل: {s.contactInfo}</p>}
                      {s.fileName && (
                        <p className="text-xs text-[#FFD015]/70 mt-1">
                          ملف مرفق: <a href={s.fileUrl || "#"} target="_blank" rel="noreferrer" className="underline">{s.fileName}</a>
                        </p>
                      )}
                      <div className="flex gap-2 mt-3">
                        {s.telegramSent !== 1 && (
                          <Button
                            onClick={() => {
                              navigator.clipboard.writeText(`${s.body}${s.contactInfo ? `\nتواصل: ${s.contactInfo}` : ""}`);
                              toast.success("تم نسخ المشاركة، الصقها في تيليجرام @cplu_s ثم علّمها كمُرسلة");
                            }}
                            variant="outline"
                            className="h-8 border-white/20 text-white/60 hover:bg-white/5 rounded-lg text-xs"
                          >
                            نسخ للمشاركة في تيليجرام
                          </Button>
                        )}
                        <Button
                          onClick={() => subMarkSent.mutate({ id: Number(s.id) }, { onSuccess: () => toast.success("تم تعليمها كمُرسلة") })}
                          variant="outline"
                          className="h-8 border-[#FFD015]/30 text-[#FFD015] hover:bg-[#FFD015]/10 rounded-lg text-xs"
                        >
                          تعليم كمُرسلة
                        </Button>
                        <Button
                          onClick={() => subRemove.mutate({ id: Number(s.id) }, { onSuccess: () => toast.success("تم الحذف") })}
                          variant="outline"
                          className="h-8 border-red-500/30 text-red-400 hover:bg-red-500/10 rounded-lg text-xs"
                        >
                          حذف
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : activeTab === "ads" ? (
            <motion.div
              key="ads"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <p className="text-xs text-white/40">
                مربعات الإعلانات تظهر في الصفحة الرئيسية (أعلى المحتوى / وسطه / أسفله). يمكنك وضع صورة إعلانية مع رابط، أو كود Google AdSense مجانًا.
              </p>
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  {editingAd ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editingAd ? "تعديل الإعلان" : "إضافة إعلان جديد"}
                </h3>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      placeholder="اسم الإعلان (للتعريف فقط)"
                      value={editingAd ? editingAd.title : newAdTitle}
                      onChange={(e) => {
                        if (editingAd) setEditingAd({ ...editingAd, title: e.target.value });
                        else setNewAdTitle(e.target.value);
                      }}
                      className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl"
                    />
                    <select
                      value={editingAd ? editingAd.positionKey : newAdPosition}
                      onChange={(e) => {
                        if (editingAd) setEditingAd({ ...editingAd, positionKey: e.target.value as "top" | "mid" | "bottom" });
                        else setNewAdPosition(e.target.value as "top" | "mid" | "bottom");
                      }}
                      className="h-11 bg-white/5 border border-white/10 text-white rounded-xl px-3 text-sm"
                    >
                      <option value="top" className="text-[#0f1130]">أعلى المحتوى</option>
                      <option value="mid" className="text-[#0f1130]">وسط المحتوى</option>
                      <option value="bottom" className="text-[#0f1130]">أسفل المحتوى</option>
                    </select>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 4 * 1024 * 1024) { toast.error("حجم الصورة يتجاوز 4 ميغابايت"); return; } const reader = new FileReader(); reader.onload = () => adUploadImage.mutate({ base64: reader.result as string, mimeType: f.type }); reader.readAsDataURL(f); e.target.value = ""; }}
                      className="hidden"
                      id="ad-image-upload"
                    />
                    <Button asChild variant="outline" className="h-11 border-white/20 text-white/60 hover:bg-white/5 rounded-xl">
                      <label htmlFor="ad-image-upload" className="cursor-pointer flex items-center gap-2 w-full justify-center">
                        <ImageIcon className="w-4 h-4" />
                        رفع صورة الإعلان
                      </label>
                    </Button>
                    <Input
                      placeholder="رابط صورة خارجي (اختياري)"
                      value={editingAd ? editingAd.imageUrl || "" : newAdImageUrl}
                      onChange={(e) => {
                        if (editingAd) setEditingAd({ ...editingAd, imageUrl: e.target.value });
                        else setNewAdImageUrl(e.target.value);
                      }}
                      className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl"
                    />
                  </div>
                  <Input
                    placeholder="رابط الوجهة عند الضغط على الإعلان (اختياري)"
                    value={editingAd ? editingAd.linkUrl || "" : newAdLinkUrl}
                    onChange={(e) => {
                      if (editingAd) setEditingAd({ ...editingAd, linkUrl: e.target.value });
                      else setNewAdLinkUrl(e.target.value);
                    }}
                    className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl"
                  />
                  <Textarea
                    placeholder="أو كود Google AdSense (لصق وسم <script>...) — يُعرض في المكان بدل الصورة"
                    value={editingAd ? editingAd.adSenseCode || "" : newAdSenseCode}
                    onChange={(e) => {
                      if (editingAd) setEditingAd({ ...editingAd, adSenseCode: e.target.value });
                      else setNewAdSenseCode(e.target.value);
                    }}
                    className="min-h-[80px] bg-white/5 border-white/10 text-white placeholder:text-white/30 rounded-xl font-mono text-xs"
                  />
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-white/60 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={(editingAd ? editingAd.isActive !== 0 : newAdActive === 1) ? true : false}
                        onChange={(e) => {
                          if (editingAd) setEditingAd({ ...editingAd, isActive: e.target.checked ? 1 : 0 });
                          else setNewAdActive(e.target.checked ? 1 : 0);
                        }}
                        className="accent-[#FFD015]"
                      />
                      الإعلان نشط (يظهر للزوار)
                    </label>
                  </div>
                  <div className="flex gap-3">
                    {editingAd ? (
                      <>
                        <Button onClick={handleSaveEditAd} className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold px-6 h-10 rounded-xl">
                          <Save className="w-4 h-4 ml-2" />
                          حفظ التعديل
                        </Button>
                        <Button onClick={() => setEditingAd(null)} variant="outline" className="border-white/20 text-white/60 hover:bg-white/5 px-6 h-10 rounded-xl">
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button onClick={handleAddAd} className="bg-[#FFD015] hover:bg-[#e6bc14] text-[#0f1130] font-bold px-6 h-10 rounded-xl">
                        <Plus className="w-4 h-4 ml-2" />
                        إضافة الإعلان
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                {adsData.map((ad) => (
                  <div key={ad.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                    {ad.imageUrl ? (
                      <img src={ad.imageUrl} alt={ad.title} className="w-20 h-12 object-cover rounded-lg border border-white/10" />
                    ) : ad.adSenseCode ? (
                      <div className="w-20 h-12 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[10px] text-white/30">AdSense</div>
                    ) : (
                      <div className="w-20 h-12 rounded-lg bg-[#222590]/30 border border-white/10 flex items-center justify-center text-[10px] text-white/40">بدون صورة</div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-white text-sm truncate">{ad.title}</h4>
                      <p className="text-[11px] text-white/40">
                        {ad.positionKey === "top" ? "أعلى المحتوى" : ad.positionKey === "mid" ? "وسط المحتوى" : "أسفل المحتوى"}
                        {ad.linkUrl && <span className="mx-1">•</span>}
                        {ad.linkUrl && <span className="text-[#FFD015]/70 break-all">{ad.linkUrl}</span>}
                      </p>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${ad.isActive === 1 ? "bg-green-500/20 text-green-300 border border-green-500/30" : "bg-white/5 text-white/40 border border-white/10"}`}>
                      {ad.isActive === 1 ? "نشط" : "متوقف"}
                    </span>
                    <button
                      onClick={() => setEditingAd(ad)}
                      className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
                      title="تعديل"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-white/40" />
                    </button>
                    <button
                      onClick={() => adsRemove.mutate({ id: Number(ad.id) }, { onSuccess: () => toast.success("تم حذف الإعلان") })}
                      disabled={adsRemove.isPending}
                      className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-white/40" />
                    </button>
                  </div>
                ))}
                {adsData.length === 0 && <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-white/40 text-sm">لا توجد إعلانات بعد</div>}
              </div>
            </motion.div>
          ) : activeTab === "programs" ? (
            <motion.div
              key="programs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <p className="text-xs text-white/40">
                إضافة برنامج تلفزيوني مع قائمة حلقاته: أضف البرنامج أولًا ثم افتحه لإضافة الحلقات وتشغيلها داخل الموقع.
              </p>

              {/* Add/Edit Program Form */}
              <div className="rounded-2xl p-6 border border-white/10 bg-white/5">
                <h3 className="text-sm font-bold text-[#FFD015] mb-4 flex items-center gap-2">
                  {editingProgram ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editingProgram ? "تعديل البرنامج" : "إضافة برنامج جديد"}
                </h3>

                <div className="space-y-4">
                  <Input
                    placeholder="اسم البرنامج (مثال: الميزة الذهبية)"
                    value={editingProgram ? editingProgram.title : newProgramTitle}
                    onChange={(e) => {
                      if (editingProgram) {
                        setEditingProgram({ ...editingProgram, title: e.target.value });
                      } else {
                        setNewProgramTitle(e.target.value);
                      }
                    }}
                    className="h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                  />

                  <Textarea
                    placeholder="وصف البرنامج (اختياري)"
                    value={editingProgram ? editingProgram.description : newProgramDescription}
                    onChange={(e) => {
                      if (editingProgram) {
                        setEditingProgram({ ...editingProgram, description: e.target.value });
                      } else {
                        setNewProgramDescription(e.target.value);
                      }
                    }}
                    className="min-h-[80px] bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl resize-none"
                  />

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleProgramImageUpload(e.target.files?.[0])}
                      className="hidden"
                      id="program-image-upload"
                    />
                    <Button
                      asChild
                      variant="outline"
                      className="h-12 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                    >
                      <label htmlFor="program-image-upload" className="cursor-pointer flex items-center gap-2 w-full justify-center">
                        <ImageIcon className="w-4 h-4" />
                        رفع صورة البرنامج
                      </label>
                    </Button>
                    <Input
                      placeholder="أو رابط صورة خارجي (اختياري)"
                      value={editingProgram ? editingProgram.imageUrl : newProgramImageUrl}
                      onChange={(e) => {
                        if (editingProgram) {
                          setEditingProgram({ ...editingProgram, imageUrl: e.target.value });
                        } else {
                          setNewProgramImageUrl(e.target.value);
                        }
                      }}
                      className="flex-1 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                    {(editingProgram ? editingProgram.imageUrl : newProgramImageUrl) && (
                      <img
                        src={editingProgram ? editingProgram.imageUrl : newProgramImageUrl}
                        alt="معاينة"
                        className="h-12 w-20 object-cover rounded-lg border border-white/10"
                      />
                    )}
                  </div>

                  <div className="flex gap-3">
                    {editingProgram ? (
                      <>
                        <Button
                          onClick={handleSaveEditProgram}
                          className="flex-1 h-12 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl"
                        >
                          <Save className="w-4 h-4 ml-2" />
                          حفظ التعديل
                        </Button>
                        <Button
                          onClick={() => setEditingProgram(null)}
                          variant="outline"
                          className="h-12 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                        >
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button
                        onClick={handleAddProgram}
                        className="flex-1 h-12 bg-[#222590] hover:bg-[#1a1d5a] text-white font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] shadow-lg shadow-[#222590]/20"
                      >
                        <Plus className="w-4 h-4 ml-2" />
                        إضافة البرنامج
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Programs List */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <GripVertical className="w-4 h-4 text-white/40" />
                  <span className="text-xs text-white/40">اسحب لإعادة ترتيب البرامج</span>
                </div>

                <DragDropContext onDragEnd={handleDragEndPrograms}>
                  <Droppable droppableId="programs-list">
                    {(provided) => (
                      <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-3">
                        {programs.length === 0 ? (
                          <div className="text-center py-12 text-white/30 text-sm">
                            <Video className="w-8 h-8 mx-auto mb-3 opacity-30" />
                            <p>لا توجد برامج مضافة بعد</p>
                            <p className="text-xs mt-1">أضف أول برنامج من النموذج أعلاه ثم أدر حلقاته</p>
                          </div>
                        ) : (
                          programs.map((program, index) => (
                            <Draggable key={program.id} draggableId={program.id} index={index}>
                              {(provided, snapshot) => (
                                <motion.div
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  animate={snapshot.isDragging ? { scale: 1.02, boxShadow: "0 10px 40px rgba(0,0,0,0.4)" } : {}}
                                  transition={{ duration: 0.15 }}
                                  className={`p-4 rounded-xl border transition-all duration-200 ${
                                    snapshot.isDragging
                                      ? "bg-[#222590] border-[#FFD015]/50 shadow-xl"
                                      : editingProgram?.id === program.id
                                      ? "bg-[#FFD015]/5 border-[#FFD015]/30"
                                      : "bg-white/5 border-white/10 hover:border-[#FFD015]/20"
                                  }`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div {...provided.dragHandleProps} className="cursor-grab active:cursor-grabbing p-1 text-white/30 hover:text-white/60 transition-colors">
                                      <GripVertical className="w-5 h-5" />
                                    </div>

                                    {program.imageUrl && (
                                      <img
                                        src={program.imageUrl}
                                        alt={program.title}
                                        className="w-24 h-16 object-cover rounded-lg border border-white/10 shrink-0"
                                      />
                                    )}

                                    <div className="flex-1 min-w-0">
                                      <h4 className="text-sm font-bold text-white truncate">{program.title}</h4>
                                      {program.description && (
                                        <p className="text-xs text-white/40 truncate mt-0.5">{program.description}</p>
                                      )}
                                      <p className="text-[10px] text-white/30 mt-1">
                                        {(episodesByProgram[program.id]?.length ?? 0)} حلقة — {new Date(program.createdAt).toLocaleDateString("ar-IQ")}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        onClick={() => setSelectedProgram(selectedProgram?.id === program.id ? null : program)}
                                        className={`px-4 h-9 rounded-lg flex items-center gap-1.5 text-xs font-bold transition-colors ${
                                          selectedProgram?.id === program.id
                                            ? "bg-[#FFD015]/20 border border-[#FFD015]/30 text-[#FFD015]"
                                            : "bg-white/5 border border-white/10 text-white/60 hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30"
                                        }`}
                                        title="إدارة الحلقات"
                                      >
                                        <Video className="w-3.5 h-3.5" />
                                        الحلقات
                                      </button>
                                      <button
                                        onClick={() => handleStartEditProgram(program)}
                                        className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30 transition-colors"
                                        title="تعديل"
                                      >
                                        <Edit3 className="w-4 h-4 text-white/40" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteProgram(program.id)}
                                        className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                        title="حذف"
                                      >
                                        <Trash2 className="w-4 h-4 text-white/40 hover:text-red-400" />
                                      </button>
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </Draggable>
                          ))
                        )}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </DragDropContext>
              </div>

              {/* Episodes Management for selected program */}
              <AnimatePresence>
                {selectedProgram && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl p-6 border border-[#FFD015]/30 bg-[#1a1d5a] space-y-5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#FFD015] flex items-center gap-2">
                          <Video className="w-4 h-4" />
                          حلقات: {selectedProgram.title}
                        </h3>
                        <button
                          onClick={() => {
                            setSelectedProgram(null);
                            setPlayingEpisode(null);
                          }}
                          className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                        >
                          <XCircle className="w-4 h-4 text-white/60" />
                        </button>
                      </div>

                      {/* Playing episode */}
                      {playingEpisode && (
                        <div className="rounded-xl overflow-hidden bg-black">
                          <iframe
                            width="100%"
                            height="100%"
                            style={{ aspectRatio: "16/9", width: "100%", minHeight: 240 }}
                            src={`https://www.youtube.com/embed/${playingEpisode.youtubeId}?autoplay=1`}
                            title={playingEpisode.title}
                            frameBorder="0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                          />
                        </div>
                      )}

                      {/* Seasons management */}
                      <div className="rounded-xl border border-white/10 bg-black/10 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-white">مواسم البرنامج</p>
                            <p className="text-[11px] text-white/45">اربط كل حلقة بموسمها لتظهر مرتبة للمتابعين.</p>
                          </div>
                          <span className="rounded-full bg-[#FFD015]/10 px-2.5 py-1 text-xs font-bold text-[#FFD015]">
                            {(seasonsByProgram[selectedProgram.id] ?? []).length} مواسم
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(seasonsByProgram[selectedProgram.id] ?? []).map((season) => (
                            <span key={season.id} className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 py-1 pr-2.5 pl-1 text-xs text-white/75">
                              <span>{season.title}</span>
                              <button
                                type="button"
                                onClick={() => programSeasonRemove.mutate({ id: season.id })}
                                className="grid h-6 w-6 place-items-center rounded-full text-white/45 hover:bg-red-500/20 hover:text-red-300"
                                aria-label={`حذف ${season.title}`}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </button>
                            </span>
                          ))}
                          {(seasonsByProgram[selectedProgram.id] ?? []).length === 0 && (
                            <span className="text-xs text-white/35">لم يضف أي موسم بعد، ويمكنك إبقاء الحلقة خارج موسم مؤقتًا.</span>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Input
                            value={newSeasonTitle}
                            onChange={(event) => setNewSeasonTitle(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                handleAddSeason();
                              }
                            }}
                            placeholder="اسم الموسم، مثال: الموسم الأول"
                            className="h-10 bg-white/5 border-white/10 text-white placeholder:text-white/30"
                          />
                          <Button type="button" onClick={handleAddSeason} disabled={programSeasonCreate.isPending} className="h-10 shrink-0 bg-[#FFD015] text-[#10123a] hover:bg-[#ffe05c]">
                            <Plus className="ml-1 h-4 w-4" />
                            موسم
                          </Button>
                        </div>
                      </div>

                      {/* Add episode form */}
                      <div className="space-y-4">
                        <div className="relative">
                          <Link2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                          <Input
                            placeholder="رابط حلقة يوتيوب..."
                            value={newEpisodeUrl}
                            onChange={(e) => setNewEpisodeUrl(e.target.value)}
                            className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                          />
                        </div>
                        <Input
                          placeholder="عنوان الحلقة (مثال: الحلقة 1 - الضيف الأول)"
                          value={newEpisodeTitle}
                          onChange={(e) => setNewEpisodeTitle(e.target.value)}
                          className="h-11 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl"
                        />
                        <Textarea
                          placeholder="وصف الحلقة (اختياري)"
                          value={newEpisodeDescription}
                          onChange={(e) => setNewEpisodeDescription(e.target.value)}
                          className="min-h-[70px] bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 rounded-xl resize-none"
                        />
                        <div>
                          <label className="mb-1.5 block text-xs text-white/50">الموسم</label>
                          <select
                            value={newEpisodeSeasonId}
                            onChange={(event) => setNewEpisodeSeasonId(event.target.value)}
                            className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-white outline-none focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20"
                          >
                            <option value="none" className="bg-[#1a1d5a]">خارج موسم / محتوى خاص</option>
                            {(seasonsByProgram[selectedProgram.id] ?? []).map((season) => (
                              <option key={season.id} value={String(season.id)} className="bg-[#1a1d5a]">{season.title}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-white/50 mb-1.5">يوم البث (للجدول الأسبوعي)</label>
                            <select
                              value={newEpisodeBroadcastDay}
                              onChange={(e) => setNewEpisodeBroadcastDay(e.target.value)}
                              className="w-full h-11 px-3 bg-white/5 border border-white/10 text-white rounded-xl focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 outline-none"
                            >
                              <option value="none" className="bg-[#1a1d5a]">غير مجدول</option>
                              <option value="السبت" className="bg-[#1a1d5a]">السبت</option>
                              <option value="الأحد" className="bg-[#1a1d5a]">الأحد</option>
                              <option value="الإثنين" className="bg-[#1a1d5a]">الإثنين</option>
                              <option value="الثلاثاء" className="bg-[#1a1d5a]">الثلاثاء</option>
                              <option value="الأربعاء" className="bg-[#1a1d5a]">الأربعاء</option>
                              <option value="الخميس" className="bg-[#1a1d5a]">الخميس</option>
                              <option value="الجمعة" className="bg-[#1a1d5a]">الجمعة</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-white/50 mb-1.5">وقت البث (HH:mm)</label>
                            <input
                              type="time"
                              dir="ltr"
                              value={newEpisodeBroadcastTime}
                              onChange={(e) => setNewEpisodeBroadcastTime(e.target.value)}
                              className="w-full h-11 px-3 bg-white/5 border border-white/10 text-white rounded-xl focus:border-[#FFD015]/50 focus:ring-[#FFD015]/20 outline-none"
                            />
                          </div>
                        </div>
                        <div className="flex gap-3">
                          {playingEpisode ? (
                            <>
                              <Button
                                onClick={handleSaveEditEpisode}
                                className="flex-1 h-12 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl"
                              >
                                <Save className="w-4 h-4 ml-2" />
                                حفظ تعديل الحلقة
                              </Button>
                              <Button
                                onClick={() => setPlayingEpisode(null)}
                                variant="outline"
                                className="h-12 border-white/20 text-white/60 hover:bg-white/5 rounded-xl"
                              >
                                إلغاء
                              </Button>
                            </>
                          ) : (
                            <Button
                              onClick={handleAddEpisode}
                              className="flex-1 h-12 bg-[#222590] hover:bg-[#1a1d5a] text-white font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] shadow-lg shadow-[#222590]/20"
                            >
                              <Plus className="w-4 h-4 ml-2" />
                              إضافة الحلقة
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Episodes List */}
                      <div>
                        <div className="flex items-center gap-2 mb-3">
                          <GripVertical className="w-4 h-4 text-white/40" />
                          <span className="text-xs text-white/40">اسحب لإعادة ترتيب الحلقات</span>
                        </div>
                        <DragDropContext onDragEnd={handleDragEndEpisodes}>
                          <Droppable droppableId={`episodes-${selectedProgram.id}`}>
                            {(provided) => {
                              const eps = episodesByProgram[selectedProgram.id] ?? [];
                              return (
                                <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-3">
                                  {eps.length === 0 ? (
                                    <div className="text-center py-8 text-white/30 text-sm">
                                      <Video className="w-8 h-8 mx-auto mb-3 opacity-30" />
                                      <p>لا توجد حلقات لهذا البرنامج بعد</p>
                                      <p className="text-xs mt-1">أضف أول حلقة من النموذج أعلاه</p>
                                    </div>
                                  ) : (
                                    eps.map((ep, index) => (
                                      <Draggable key={ep.id} draggableId={ep.id} index={index}>
                                        {(provided, snapshot) => (
                                          <div
                                            ref={provided.innerRef}
                                            {...provided.draggableProps}
                                            className={`flex items-center gap-3 p-4 rounded-xl border transition-all duration-200 ${
                                              snapshot.isDragging
                                                ? "bg-[#222590] border-[#FFD015]/50 shadow-xl"
                                                : playingEpisode?.id === ep.id
                                                ? "bg-[#FFD015]/5 border-[#FFD015]/30"
                                                : "bg-white/5 border-white/10 hover:border-[#FFD015]/20"
                                            }`}
                                          >
                                            <div {...provided.dragHandleProps} className="cursor-grab active:cursor-grabbing p-1 text-white/30 hover:text-white/60 transition-colors">
                                              <GripVertical className="w-5 h-5" />
                                            </div>
                                            <button
                                              onClick={() => setPlayingEpisode(playingEpisode?.id === ep.id ? null : ep)}
                                              className="relative w-24 h-16 rounded-lg overflow-hidden bg-black shrink-0 group cursor-pointer"
                                            >
                                              <img
                                                src={`https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`}
                                                alt={ep.title}
                                                className="w-full h-full object-cover"
                                                onError={(e) => {
                                                  e.currentTarget.src = `https://i.ytimg.com/vi/${ep.youtubeId}/mqdefault.jpg`;
                                                }}
                                              />
                                              <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/50 transition-colors">
                                                <MonitorPlay className={`w-6 h-6 ${playingEpisode?.id === ep.id ? "text-red-500" : "text-white"}`} />
                                              </div>
                                            </button>
                                            <div className="flex-1 min-w-0">
                                              <h4 className="text-sm font-bold text-white truncate">{ep.title}</h4>
                                              {ep.description && (
                                                <p className="text-xs text-white/40 truncate mt-0.5">{ep.description}</p>
                                              )}
                                              <p className="text-[10px] text-white/30 mt-1">
                                                {new Date(ep.createdAt).toLocaleDateString("ar-IQ")} • {ep.viewCount} مشاهدة
                                              </p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                              <button
                                                onClick={() => handleStartEditEpisode(ep)}
                                                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30 transition-colors"
                                                title="تعديل"
                                              >
                                                <Edit3 className="w-4 h-4 text-white/40" />
                                              </button>
                                              <button
                                                onClick={() => handleToggleRecommended(ep.programId, ep.id)}
                                                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                                                  programs.find((pr) => pr.id === ep.programId)?.recommendedEpisodeId === Number(ep.id)
                                                    ? "bg-[#FFD015]/20 border-[#FFD015]/50 text-[#FFD015]"
                                                    : "bg-white/5 border-white/10 hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30 text-white/40"
                                                }`}
                                                title={programs.find((pr) => pr.id === ep.programId)?.recommendedEpisodeId === Number(ep.id) ? "إلغاء الحلقة الموصى بها" : "جعلها الحلقة الموصى بها (تظهر أولًا للمشاهدين)"}
                                              >
                                                <Star className="w-4 h-4" />
                                              </button>
                                              <button
                                                onClick={() => setPlayingEpisode(playingEpisode?.id === ep.id ? null : ep)}
                                                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-green-500/20 hover:border-green-500/30 transition-colors"
                                                title="تشغيل داخل الموقع"
                                              >
                                                {playingEpisode?.id === ep.id ? (
                                                  <XCircle className="w-4 h-4 text-red-400" />
                                                ) : (
                                                  <Play className="w-4 h-4 text-green-400" />
                                                )}
                                              </button>
                                              <button
                                                onClick={() => handleDeleteEpisode(ep.id)}
                                                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                                title="حذف"
                                              >
                                                <Trash2 className="w-4 h-4 text-white/40 hover:text-red-400" />
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                      </Draggable>
                                    ))
                                  )}
                                  {provided.placeholder}
                                </div>
                              );
                            }}
                          </Droppable>
                        </DragDropContext>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ) : activeTab === "settings" ? (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Password Change */}
              <div className="bg-white/5 rounded-2xl border border-white/10 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-[#222590] flex items-center justify-center border border-[#FFD015]/30">
                    <ShieldCheck className="w-5 h-5 text-[#FFD015]" />
                  </div>
                  <h3 className="text-lg font-bold text-white">تغيير كلمة المرور</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="password"
                      placeholder="كلمة المرور الحالية"
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="password"
                      placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="password"
                      placeholder="تأكيد كلمة المرور الجديدة"
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleChangePassword()}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                </div>

                <Button
                  onClick={handleChangePassword}
                  disabled={passwordChange.isPending}
                  className="mt-4 h-12 px-8 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] disabled:opacity-60"
                >
                  {passwordChange.isPending ? (
                    <><span className="animate-spin inline-block w-4 h-4 border-2 border-[#0f1130] border-t-transparent rounded-full ml-2" />جارٍ التغيير...</>
                  ) : (
                    <><ShieldCheck className="w-4 h-4 ml-2" />تغيير كلمة المرور</>
                  )}
                </Button>
                <p className="text-xs text-white/30 mt-3">
                  ملاحظة: بعد تغيير كلمة المرور، ستبقى جالستك نشطة، لكن يجب استخدام كلمة المرور الجديدة عند تسجيل الدخول في الأجهزة الأخرى.
                </p>
              </div>
              {/* Username Change */}
              <div className="bg-white/5 rounded-2xl border border-white/10 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-[#222590] flex items-center justify-center border border-[#FFD015]/30">
                    <Users className="w-5 h-5 text-[#FFD015]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">اسم مستخدم لوحة التحكم</h3>
                    <p className="text-xs text-white/40 mt-0.5">
                      الحالي: <span className="font-black text-[#FFD015]">{currentAdminUsername || "—"}</span>
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="relative">
                    <LogIn className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="text"
                      placeholder="اسم المستخدم الجديد (أحرف وأرقام فقط)"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="password"
                      placeholder="كلمة المرور الحالية للتأكيد"
                      value={usernamePw}
                      onChange={(e) => setUsernamePw(e.target.value)}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="password"
                      placeholder="تأكيد كلمة المرور"
                      value={confirmUsernamePw}
                      onChange={(e) => setConfirmUsernamePw(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleUsernameChange()}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                </div>
                <Button
                  onClick={handleUsernameChange}
                  disabled={usernameChange.isPending}
                  className="mt-4 h-12 px-8 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] disabled:opacity-60"
                >
                  {usernameChange.isPending ? (
                    <><span className="animate-spin inline-block w-4 h-4 border-2 border-[#0f1130] border-t-transparent rounded-full ml-2" />جارٍ التغيير...</>
                  ) : (
                    <><Users className="w-4 h-4 ml-2" />تغيير اسم المستخدم</>
                  )}
                </Button>
                <p className="text-xs text-white/30 mt-3">
                  ملاحظة: بعد تغيير اسم المستخدم يجب تسجيل الدخول به في الأجهزة الأخرى، وسيبقى تسجيل دخولك الحالي في هذا المتصفح نشطًا.
                </p>
              </div>

              {/* Welcome popup customization */}
              <div className="bg-white/5 rounded-2xl border border-white/10 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-[#222590] flex items-center justify-center border border-[#FFD015]/30">
                    <MessageSquareText className="w-5 h-5 text-[#FFD015]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">تخصيص نافذة الترحيب</h3>
                    <p className="text-xs text-white/40 mt-0.5">الرسالة والعنوان اللذان تظهران للزوار في النافذة الترحيبية (تظهر مرة في الجلسة، مع زر «لا تظهر مجددًا»)</p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 mb-4 bg-[#0f1130] border border-white/10 rounded-xl p-4">
                  <div>
                    <p className="text-sm font-bold text-white">تفعيل النافذة الترحيبية</p>
                    <p className="text-[11px] text-white/45 mt-1">عند الإيقاف لن تظهر النافذة تلقائيًا للزوار</p>
                  </div>
                  <Switch
                    checked={welcomeEnabled}
                    onCheckedChange={(v) => setWelcomeEnabled(v)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4">
                  <div className="relative">
                    <MessageSquareText className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="text"
                      placeholder="عنوان النافذة (اختياري)"
                      value={welcomeTitle}
                      onChange={(e) => setWelcomeTitle(e.target.value)}
                      className="pr-10 h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <FileText className="absolute right-3 top-4 w-4 h-4 text-white/40" />
                    <Textarea
                      placeholder="رسالة الترحيب المعروضة للزائر (اختياري)"
                      value={welcomeBody}
                      onChange={(e) => setWelcomeBody(e.target.value)}
                      rows={3}
                      className="pr-10 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl resize-none"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-white/35 mt-3">
                  عند ترك العنوان والرسالة فارغين تظهر رسالة ترحيبية عشوائية افتراضية.
                </p>
                <Button
                  onClick={handleSaveWelcome}
                  disabled={welcomeSave.isPending}
                  className="mt-4 h-12 px-8 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] disabled:opacity-60"
                >
                  {welcomeSave.isPending ? (
                    <><span className="animate-spin inline-block w-4 h-4 border-2 border-[#0f1130] border-t-transparent rounded-full ml-2" />جارٍ الحفظ...</>
                  ) : (
                    <><Save className="w-4 h-4 ml-2" />حفظ إعدادات الترحيب</>
                  )}
                </Button>
              </div>
              {/* Categories Management */}
              <div className="bg-white/5 rounded-2xl border border-white/10 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-[#222590] flex items-center justify-center border border-[#FFD015]/30">
                    <Settings className="w-5 h-5 text-[#FFD015]" />
                  </div>
                  <h3 className="text-lg font-bold text-white">إدارة أقسام الفيديوهات</h3>
                </div>

                <p className="text-sm text-white/50 mb-4">
                  أضف أو احذف أقسام الفيديوهات التي تظهر في القائمة وشرائط التصفية في الصفحة الرئيسية.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                  <Input
                    type="text"
                    placeholder="اسم القسم الجديد"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
                    className="h-12 bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-[#FFD015]/50 rounded-xl"
                  />
                  <Button
                    onClick={handleAddCategory}
                    variant="outline"
                    className="h-12 px-6 border-[#FFD015]/30 text-[#FFD015] hover:bg-[#FFD015]/10 font-bold rounded-xl"
                  >
                    <Plus className="w-4 h-4 ml-2" />
                    إضافة قسم
                  </Button>
                </div>

                {managedCategories.length > 0 ? (
                  <div className="flex flex-wrap gap-2 mb-6">
                    {managedCategories.map((cat) => (
                      <div
                        key={cat}
                        className="flex items-center gap-2 bg-[#1a1d5a] border border-[#FFD015]/20 rounded-xl px-4 py-2"
                      >
                        <span className="text-sm font-bold text-white">{cat}</span>
                        <button
                          onClick={() => handleRemoveCategory(cat)}
                          className="text-white/30 hover:text-red-400 transition-colors"
                          title="حذف"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-white/30 mb-6">لا توجد أقسام بعد</p>
                )}

                <Button
                  onClick={handleSaveCategories}
                  disabled={categoriesSave.isPending || categoriesLoading}
                  className="h-12 px-8 bg-[#FFD015] hover:bg-[#e6bc13] text-[#0f1130] font-bold rounded-xl transition-all duration-200 hover:scale-[1.02] disabled:opacity-60"
                >
                  {categoriesSave.isPending ? (
                    <><span className="animate-spin inline-block w-4 h-4 border-2 border-[#0f1130] border-t-transparent rounded-full ml-2" />جارٍ الحفظ...</>
                  ) : (
                    <><Save className="w-4 h-4 ml-2" />حفظ الأقسام</>
                  )}
                </Button>
              </div>
            </motion.div>
          ) : activeTab === "stats" ? (
            <motion.div
              key="stats"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="space-y-8"
            >
              {/* Channel operations */}
              <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
                <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
                  <div className="flex items-center gap-3">
                    <Activity className="w-5 h-5 text-[#FFD015]" />
                    <div>
                      <h3 className="text-lg font-bold text-white">مراقبة تشغيل القناة</h3>
                      <p className="text-xs text-white/45 mt-1">تُحدّث المؤشرات تلقائيًا كل 30 ثانية من بيانات الموقع.</p>
                    </div>
                  </div>
                  {operationsOverview?.checkedAt && (
                    <span className="text-[11px] text-white/45 bg-[#0f1130] border border-white/10 rounded-full px-3 py-1.5">
                      آخر فحص: {new Date(operationsOverview.checkedAt).toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
                    <div className="flex items-center justify-between gap-3 text-xs text-white/55">
                      <span>حالة البث</span>
                      <span className={`w-2.5 h-2.5 rounded-full ${operationsOverview?.stream.isLive ? "bg-emerald-400" : "bg-white/30"}`} />
                    </div>
                    <p className="text-base font-bold text-white mt-3">{operationsOverview?.stream.isLive ? "بث مباشر الآن" : "لا يوجد بث مباشر"}</p>
                    <p className={`text-[11px] mt-2 ${operationsOverview?.stream.configured && operationsOverview?.stream.urlValid ? "text-emerald-300" : "text-amber-300"}`}>
                      {operationsOverview?.stream.configured ? (operationsOverview?.stream.urlValid ? "رابط البث مضبوط" : "تحقق من رابط YouTube") : "لم يُضبط رابط للبث"}
                    </p>
                  </div>
                  <div className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-white/55">تنبيهات المتابعين</p>
                    <p className="text-2xl font-black text-[#FFD015] mt-3">{(operationsOverview?.notifications.pushSubscribers ?? 0).toLocaleString("ar-IQ")}</p>
                    <p className="text-[11px] text-white/45 mt-2">{(operationsOverview?.notifications.streamReminders ?? 0).toLocaleString("ar-IQ")} تذكير بث مفعّل</p>
                  </div>
                  <div className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-white/55">طلبات تيليغرام المعلّقة</p>
                    <p className={`text-2xl font-black mt-3 ${(operationsOverview?.notifications.pendingTelegramSubmissions ?? 0) > 0 ? "text-amber-300" : "text-emerald-300"}`}>
                      {(operationsOverview?.notifications.pendingTelegramSubmissions ?? 0).toLocaleString("ar-IQ")}
                    </p>
                    <p className="text-[11px] text-white/45 mt-2">نماذج التواصل التي لم تُرسل بعد</p>
                  </div>
                  <div className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
                    <p className="text-xs text-white/55">نشر إنستغرام</p>
                    <p className={`text-base font-bold mt-3 ${(operationsOverview?.instagram.recentFailures ?? 0) > 0 ? "text-red-300" : "text-emerald-300"}`}>
                      {(operationsOverview?.instagram.recentFailures ?? 0) > 0 ? `${operationsOverview?.instagram.recentFailures} إخفاق حديث` : "لا توجد إخفاقات حديثة"}
                    </p>
                    <p className="text-[11px] text-white/45 mt-2 truncate" title={operationsOverview?.instagram.latestStatus}>{operationsOverview?.instagram.latestStatus ?? "جارٍ تحميل الحالة…"}</p>
                  </div>
                </div>
                {operationsOverview?.stream.nextStreamAt && (
                  <p className="mt-4 text-xs text-[#FFD015] bg-[#FFD015]/10 border border-[#FFD015]/20 rounded-lg px-4 py-3">
                    موعد البث القادم: {new Date(operationsOverview.stream.nextStreamAt).toLocaleString("ar-IQ", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                )}
              </div>

              <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
                <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
                  <div className="flex items-center gap-3">
                    <TrendingUp className="w-5 h-5 text-[#FFD015]" />
                    <div>
                      <h3 className="text-lg font-bold text-white">ملخص التفاعل والتحويل</h3>
                      <p className="text-xs text-white/45 mt-1">إشارات مجهولة مجمّعة لآخر {conversionMetrics?.periodDays ?? 7} أيام، من دون تخزين هوية الزائر أو سلوكه التفصيلي.</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-white/45 bg-[#0f1130] border border-white/10 rounded-full px-3 py-1.5">تحديث كل دقيقة</span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                  {[
                    ["فتح البث", conversionMetrics?.metrics.open_live ?? 0, "text-red-300"],
                    ["فتح الأخبار", conversionMetrics?.metrics.open_news ?? 0, "text-sky-300"],
                    ["فتح البرامج", conversionMetrics?.metrics.open_program ?? 0, "text-violet-300"],
                    ["مشاركة المحتوى", conversionMetrics?.metrics.share_content ?? 0, "text-[#FFD015]"],
                  ].map(([label, value, color]) => (
                    <div key={String(label)} className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
                      <p className="text-xs text-white/55">{label}</p>
                      <p className={`mt-3 text-2xl font-black ${color}`}>{Number(value).toLocaleString("ar-IQ")}</p>
                    </div>
					  ))}
					</div>
					<div className="mt-4 grid grid-cols-2 gap-4">
					  <div className="bg-[#FFD015]/10 border border-[#FFD015]/30 rounded-xl p-4">
					    <p className="text-xs text-[#FFD015]/80">إجمالي مشاهدات قائمة البث</p>
					    <p className="mt-3 text-2xl font-black text-[#FFD015]">{Number(conversionMetrics?.streamPlaylistViews?.totalViews ?? 0).toLocaleString("ar-IQ")}</p>
					    <p className="mt-1 text-[10px] text-white/45">مشاهدة لجميع عناصر القائمة المتتابعة</p>
					  </div>
					  <div className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
					    <p className="text-xs text-white/55">عدد البثوث في القائمة</p>
					    <p className="mt-3 text-2xl font-black text-white">{Number(conversionMetrics?.streamPlaylistViews?.items ?? 0).toLocaleString("ar-IQ")}</p>
					    <p className="mt-1 text-[10px] text-white/45">يُحدَّث مع كل إضافة أو حذف من تبويب قائمة البث</p>
					  </div>
					</div>
				  </div>

				  <Suspense fallback={<div className="rounded-2xl border border-[#FFD015]/20 bg-[#1a1d5a] p-8 text-sm text-white/50">جارٍ تحميل التحليلات الشهرية…</div>}>
				    <MonthlyAnalyticsPanel />
				  				  </Suspense>
				  {/* Welcome popup follow-click analytics */}
				  <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
				    <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
				      <div className="flex items-center gap-3">
				        <MessageSquareText className="w-5 h-5 text-[#FFD015]" />
				        <div>
				          <h3 className="text-lg font-bold text-white">نقرات المتابعة — النافذة الترحيبية</h3>
				          <p className="text-xs text-white/45 mt-1">إجمالي النقرات على أزرار المتابعة في النافذة الترحيبية خلال آخر {conversionMetrics?.periodDays ?? 7} أيام (مجهولة، بدون هوية الزائر).</p>
				        </div>
				      </div>
				      <span className="text-[11px] text-white/45 bg-[#0f1130] border border-white/10 rounded-full px-3 py-1.5">تحديث كل دقيقة</span>
				    </div>
				    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
				      {[
				        ["يوتيوب", conversionMetrics?.metrics.welcome_follow_click ?? 0, "text-red-300", "Youtube"],
				      ].map(([label, total, color]) => (
				        <div key={String(label)} className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
				          <p className="text-xs text-white/55">إجمالي النقرات</p>
				          <p className={`mt-3 text-2xl font-black ${color}`}>{Number(total).toLocaleString("ar-IQ")}</p>
				        </div>
				      ))}
				      {[
				        ["يوتيوب", conversionMetrics?.metrics.welcome_follow_youtube ?? 0, "text-red-300"],
				        ["إنستغرام", conversionMetrics?.metrics.welcome_follow_instagram ?? 0, "text-pink-300"],
				        ["فيسبوك", conversionMetrics?.metrics.welcome_follow_facebook ?? 0, "text-blue-300"],
				        ["تيك توك", conversionMetrics?.metrics.welcome_follow_tiktok ?? 0, "text-cyan-300"],
				      ].map(([label, value, color]) => (
				        <div key={String(label)} className="bg-[#0f1130] border border-white/10 rounded-xl p-4">
				          <p className="text-xs text-white/55">{label}</p>
				          <p className={`mt-3 text-2xl font-black ${color}`}>{Number(value).toLocaleString("ar-IQ")}</p>
				        </div>
				      ))}
				    </div>
				  </div>
				  {/* Visitor statistics */}
              <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
                <div className="flex items-center gap-3 mb-6">
                  <Users className="w-5 h-5 text-[#FFD015]" />
                  <h3 className="text-lg font-bold text-white">إحصائيات الزوار</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                  <div className="bg-[#0f1130] rounded-xl p-5 border border-white/10">
                    <div className="flex items-center gap-2 text-white/50 text-xs mb-2">
                      <Activity className="w-3.5 h-3.5" />
                      إجمالي الزوار
                    </div>
                    <div className="text-3xl font-black text-[#FFD015]">
                      {(visitorsOverview?.total ?? 0).toLocaleString("ar-IQ")}
                    </div>
                  </div>
                  <div className="bg-[#0f1130] rounded-xl p-5 border border-white/10">
                    <div className="flex items-center gap-2 text-white/50 text-xs mb-2">
                      <Calendar className="w-3.5 h-3.5" />
                      زوار اليوم
                    </div>
                    <div className="text-3xl font-black text-white">
                      {(visitorsOverview?.today ?? 0).toLocaleString("ar-IQ")}
                    </div>
                  </div>
                  <div className="bg-[#0f1130] rounded-xl p-5 border border-white/10">
                    <div className="flex items-center gap-2 text-white/50 text-xs mb-2">
                      <MessageCircle className="w-3.5 h-3.5" />
                      التعليقات
                    </div>
                    <div className="text-3xl font-black text-white">
                      {(serverComments?.length ?? 0).toLocaleString("ar-IQ")}
                    </div>
                  </div>
                </div>
                {visitorsOverview?.byDay && visitorsOverview.byDay.length > 0 && (
                  <div>
                    <p className="text-xs text-white/50 mb-3">الزوار في آخر 7 أيام</p>
                    <div className="flex items-end gap-2 h-24">
                      {visitorsOverview.byDay.map((d) => {
                        const max = Math.max(...visitorsOverview.byDay.map((x) => x.count), 1);
                        const h = Math.max(8, (d.count / max) * 100);
                        const dateLabel = d.day.slice(5).replace("-", "/");
                        return (
                          <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                            <div className="w-full bg-[#FFD015] rounded-t-md" style={{ height: `${h}%` }} title={`${d.count} زائر`} />
                            <span className="text-[10px] text-white/40">{dateLabel}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              {/* Program & episode statistics */}
              <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
                <div className="flex items-center gap-3 mb-6">
                  <Tv className="w-5 h-5 text-[#FFD015]" />
                  <h3 className="text-lg font-bold text-white">إحصائيات البرامج والحلقات</h3>
                </div>
                {!programStatsData || programStatsData.programsViews.length === 0 ? (
                  <div className="text-center py-12 bg-[#0f1130] rounded-xl border border-white/5">
                    <Tv className="w-8 h-8 text-white/20 mx-auto mb-3" />
                    <p className="text-sm text-white/40">لا توجد بيانات مشاهدة بعد</p>
                    <p className="text-xs text-white/25 mt-1">ستظهر الإحصائيات تلقائيًا عندما يشاهد الزوار حلقات البرامج</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {programStatsData.programsViews.map((stat) => (
                      <div key={stat.programId} className="bg-[#0f1130] rounded-xl border border-white/10 p-5">
                        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                          <h4 className="text-sm font-bold text-[#FFD015]">{stat.title}</h4>
                          <div className="flex items-center gap-4 text-xs text-white/50">
                            <span>{stat.totalViews.toLocaleString("ar-IQ")} مشاهدة</span>
                            <span>{stat.episodesCount} حلقة</span>
                          </div>
                        </div>
                        {stat.topEpisode && (
                          <div className="flex items-center gap-2 text-xs text-white/40 mb-3">
                            <Star className="w-3.5 h-3.5 text-[#FFD015]" />
                            <span>
                              الأكثر مشاهدة: <span className="text-white/70 font-bold">{stat.topEpisode}</span> ({stat.topEpisodeViews.toLocaleString("ar-IQ")} مشاهدة)
                            </span>
                          </div>
                        )}
                        <div className="space-y-2">
                          {programStatsData.episodeViews.filter((ep) => ep.programId === stat.programId).slice(0, 10).map((ep) => {
                            const eps = programStatsData.episodeViews.filter((x) => x.programId === stat.programId);
                            const max = Math.max(...eps.map((x) => Number(x.viewCount ?? 0)), 1);
                            const pct = Math.max(6, (Number(ep.viewCount ?? 0) / max) * 100);
                            return (
                              <div key={ep.id} className="flex items-center gap-3">
                                <span className="text-xs text-white/60 w-40 truncate shrink-0" title={ep.episodeTitle}>{ep.episodeTitle}</span>
                                <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                                  <div className="h-full bg-[#FFD015] rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="text-[10px] text-white/40 w-12 text-left shrink-0">{Number(ep.viewCount ?? 0).toLocaleString("ar-IQ")}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comments moderation */}
              <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
                <div className="flex items-center gap-3 mb-6">
                  <MessageCircle className="w-5 h-5 text-[#FFD015]" />
                  <h3 className="text-lg font-bold text-white">إدارة تعليقات البث</h3>
                </div>
                {!serverComments || serverComments.length === 0 ? (
                  <div className="text-center py-12 bg-[#0f1130] rounded-xl border border-white/5">
                    <MessageCircle className="w-8 h-8 text-white/20 mx-auto mb-3" />
                    <p className="text-sm text-white/40">لا توجد تعليقات حتى الآن</p>
                    <p className="text-xs text-white/25 mt-1">تظهر التعليقات التي يرسلها المشاهدون بجانب البث المباشر</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {serverComments.map((c) => (
                      <div key={c.id} className="bg-[#0f1130] border border-white/10 rounded-xl px-5 py-3 flex items-center gap-4">
                        <div className="w-9 h-9 rounded-full bg-[#222590] flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[#FFD015]">{c.author || "مشاهد"}</span>
                            <span className="text-[10px] text-white/35">
                              {new Date(c.createdAt).toLocaleString("ar-IQ", { dateStyle: "medium", timeStyle: "short" })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            {c.pinned === 1 && (
                              <span className="text-[10px] bg-[#FFD015]/20 text-[#FFD015] px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Pin className="w-3 h-3" />
                                مثبت
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-white/85 mt-1 leading-relaxed">{c.text}</p>
                          {c.replyText && (
                            <div className="mt-2 bg-[#222590]/50 border border-[#FFD015]/20 rounded-lg px-3 py-2">
                              <p className="text-[10px] font-bold text-[#FFD015] mb-0.5">رد إدارة القناة:</p>
                              <p className="text-xs text-white/80 leading-relaxed">{c.replyText}</p>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-1.5 shrink-0">
                          {replyingTo === c.id ? (
                            <div className="flex flex-col gap-1.5">
                              <input
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="اكتب الرد..."
                                className="w-40 h-8 text-xs bg-white/5 border border-white/20 rounded-lg px-2 text-white placeholder:text-white/30 focus:border-[#FFD015]/50"
                              />
                              <div className="flex gap-1">
                                <button
                                  onClick={() => {
                                    if (!replyText.trim()) {
                                      toast.error("اكتب نص الرد أولاً");
                                      return;
                                    }
                                    commentModerate.mutate({ id: c.id, replyText: replyText.trim() });
                                    setReplyingTo(null);
                                    setReplyText("");
                                    toast.success("تم إرسال الرد على التعليق");
                                  }}
                                  className="w-6 h-6 rounded bg-[#FFD015] text-[#0f1130] flex items-center justify-center hover:bg-[#e6bc14] transition-colors"
                                  title="حفظ الرد"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setReplyText("");
                                  }}
                                  className="w-6 h-6 rounded bg-white/10 text-white/50 flex items-center justify-center hover:bg-white/20 transition-colors"
                                  title="إلغاء"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => {
                                  setReplyingTo(replyingTo === c.id ? null : c.id);
                                  setReplyText("");
                                }}
                                className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-[#FFD015]/20 hover:border-[#FFD015]/30 transition-colors"
                                title="الرد على التعليق"
                              >
                                <Reply className="w-3.5 h-3.5 text-white/40 hover:text-[#FFD015]" />
                              </button>
                              <button
                                onClick={() =>
                                  commentModerate.mutate({ id: c.id, pinned: c.pinned === 1 ? 0 : 1 })
                                }
                                disabled={commentModerate.isPending}
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                                  c.pinned === 1
                                    ? "bg-[#FFD015]/20 border-[#FFD015]/40"
                                    : "bg-white/5 border-white/10 hover:bg-white/10"
                                }`}
                                title={c.pinned === 1 ? "إلغاء التثبيت" : "تثبيت التعليق"}
                              >
                                <Pin className={`w-3.5 h-3.5 ${c.pinned === 1 ? "text-[#FFD015]" : "text-white/40"}`} />
                              </button>
                              <button
                                onClick={() => commentRemove.mutate({ id: c.id })}
                                disabled={commentRemove.isPending}
                                className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center hover:bg-red-500/20 hover:border-red-500/30 transition-colors"
                                title="حذف التعليق"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-white/40 hover:text-red-400" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ) : activeTab === "activity" ? (
            <motion.div
              key="activity"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="space-y-8"
            >
              <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
                <div className="flex items-center gap-3 mb-6">
                  <History className="w-5 h-5 text-[#FFD015]" />
                  <div>
                    <h3 className="text-lg font-bold text-white">سجل نشاط الإدارة</h3>
                    <p className="text-xs text-white/45 mt-1">
                      يوثّق كل إضافة أو تعديل أو حذف تم من لوحة التحكم، مع اسم المستخدم ووقت العملية، ويُحدّث تلقائيًا كل 30 ثانية.
                    </p>
                  </div>
                </div>
                {!serverActivity || serverActivity.length === 0 ? (
                  <div className="text-center py-12 bg-[#0f1130] rounded-xl border border-white/5">
                    <History className="w-8 h-8 text-white/20 mx-auto mb-3" />
                    <p className="text-sm text-white/40">لا توجد أنشطة مسجلة بعد</p>
                    <p className="text-xs text-white/25 mt-1">سيظهر هنا كل ما تضيفه أو تعدله من لوحة التحكم</p>
                  </div>
                ) : (
                  <div className="relative">
                    <div className="absolute right-3 top-2 bottom-2 w-px bg-[#FFD015]/25" aria-hidden="true" />
                    <div className="space-y-3">
                      {activities.map((a) => (
                        <div key={a.id} className="relative pr-9 py-1">
                          <span
                            className={`absolute right-1.5 top-2.5 w-3.5 h-3.5 rounded-full border-2 border-[#0f1130] ${
                              a.action.startsWith("delete")
                                ? "bg-red-400"
                                : a.action.startsWith("create") || a.action.startsWith("publish")
                                  ? "bg-emerald-400"
                                  : "bg-[#FFD015]"
                            }`}
                          />
                          <div className="bg-[#0f1130] border border-white/10 rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                            <span className="font-bold text-sm text-white/80">{a.actor || "الإدارة"}</span>
                            <span className="text-xs px-2.5 py-1 rounded-full bg-[#FFD015]/10 text-[#FFD015] border border-[#FFD015]/25 whitespace-nowrap">
                              {activityLabel(a)}
                            </span>
                            {a.summary && <span className="text-sm text-white/70 truncate max-w-full sm:max-w-[400px]">{a.summary}</span>}
                            <span className="text-[11px] text-white/35 mr-auto whitespace-nowrap">{formatBaghdadTime(a.createdAt)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ) : activeTab === "lamma" ? (
            <LammaAdminTab />
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}

/**
 * Tab: لمة — إدارة قسم لمة الاجتماعي: المستخدمون (مع كلمات السر كما طلب صاحب الموقع)،
 * المنشورات، التعليقات، البلاغات، الحسابات المحظورة — مع الحذف والحظر بنقرة واحدة
 */
function LammaAdminTab() {
  const [section, setSection] = useState<"users" | "posts" | "comments" | "reports" | "banned" | "official" | "adrequests" | "auditlog" | "maintenance">("users");

  // ---- Pagination / filter state ----
  const [usersPage, setUsersPage] = useState(1);
  const [usersSearch, setUsersSearch] = useState("");
  const [usersVerified, setUsersVerified] = useState<"all" | "bronze" | "silver" | "blue" | "gold">("all");
  const [postsPage, setPostsPage] = useState(1);
  const [postsSearch, setPostsSearch] = useState("");
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsSearch, setCommentsSearch] = useState("");
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsStatus, setReportsStatus] = useState<"all" | "open" | "reviewed" | "resolved">("all");

  // ---- Confirm dialog state ----
  const [confirm, setConfirm] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);
  const confirmAction = (title: string, message: string, onConfirm: () => void) => setConfirm({ title, message, onConfirm });
  const bulkBanMutation = trpc.lamma.admin.adminBulkAction.useMutation({
    onSuccess: data => {
      toast.success(
        data.action === "ban" ? "تم حظر جميع المستخدمين" : "تم رفع الحظر عن جميع المستخدمين",
      );
      trpc.useUtils().lamma.admin.invalidate();
    },
    onError: () => toast.error("فشل تنفيذ الإجراء الجماعي"),
  });

  const usersQuery = trpc.lamma.admin.adminListUsers.useQuery(
    {
      page: usersPage,
      search: usersSearch || undefined,
      verified: usersVerified === "all" ? undefined : usersVerified,
    },
    { refetchInterval: 30000 },
  );
  const postsQuery = trpc.lamma.admin.adminListPosts.useQuery(
    { page: postsPage, search: postsSearch || undefined },
    { refetchInterval: 30000 },
  );
  const commentsQuery = trpc.lamma.admin.adminListComments.useQuery(
    { page: commentsPage, search: commentsSearch || undefined },
    { refetchInterval: 30000 },
  );
  const reportsQuery = trpc.lamma.admin.adminListReports.useQuery(
    { page: reportsPage, status: reportsStatus === "all" ? undefined : reportsStatus },
    { refetchInterval: 30000 },
  );
  const bannedQuery = trpc.lamma.admin.bannedUsers.useQuery(undefined, { refetchInterval: 30000 });

  // ---- Commercial ad requests ----
  const [adReviewStatus, setAdReviewStatus] = useState<"all" | "pending" | "approved" | "rejected" | "expired">("all");
  const adRequestsQuery = trpc.lamma.admin.adModeration.list.useQuery({ status: adReviewStatus }, { refetchInterval: 15000 });
  const adApproveMutation = trpc.lamma.admin.adModeration.approve.useMutation({
    onSuccess: (_, vars) => {
      toast.success("تم اعتماد الإعلان — يظهر الآن في الموقع الكامل");
      void vars;
      adRequestsQuery.refetch();
      trpc.useUtils().admin.ads.list.invalidate();
    },
    onError: err => toast.error(err.message || "فشل اعتماد الإعلان"),
  });
  const adRejectMutation = trpc.lamma.admin.adModeration.reject.useMutation({
    onSuccess: () => {
      toast.success("تم رفض الطلب وإشعار المالك");
      adRequestsQuery.refetch();
    },
    onError: err => toast.error(err.message || "فشل رفض الطلب"),
  });

  // ---- Official gold accounts (multiple, e.g. cplus_tv + hassan_clos) ----
  const [officialTargetId, setOfficialTargetId] = useState<number | null>(null);
  const officialUsersQuery = trpc.lamma.admin.adminListOfficials.useQuery(undefined, { refetchInterval: 15000 });
  // ---- Official account editor ----
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState("");
  const [editAvatarPreview, setEditAvatarPreview] = useState("");
  const [editAvatarError, setEditAvatarError] = useState("");
  const officialPostsQuery = trpc.lamma.admin.adminListPosts.useQuery(
    { page: 1, pageSize: 50, userId: officialTargetId ?? undefined },
    { refetchInterval: 30000 },
  );
  const [postText, setPostText] = useState("");
  const [postImageUrl, setPostImageUrl] = useState("");
  const [postImagePreview, setPostImagePreview] = useState<string>("");
  const [officialUploadError, setOfficialUploadError] = useState<string>("");
  const officialImageUpload = trpc.lamma.posts.uploadMedia.useMutation({
    onSuccess: (res: { url: string }) => {
      setPostImageUrl(res.url);
      setOfficialUploadError("");
      toast.success("تم رفع الصورة بنجاح");
    },
    onError: (err: any) => {
      setPostImagePreview("");
      setOfficialUploadError(err.message || "فشل رفع الصورة");
      toast.error(err.message || "فشل رفع الصورة");
    },
  });
  const handleOfficialImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setOfficialUploadError("الملف يجب أن يكون صورة");
      toast.error("الملف يجب أن يكون صورة");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setOfficialUploadError("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
      toast.error("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
      return;
    }
    setOfficialUploadError("");
    const url = URL.createObjectURL(file);
    setPostImagePreview(url);
    setPostImageUrl("");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const comma = dataUrl.indexOf(",");
      officialImageUpload.mutate({ base64: dataUrl.slice(comma + 1), mimeType: file.type });
    };
    reader.onerror = () => {
      URL.revokeObjectURL(url);
      setPostImagePreview("");
      setOfficialUploadError("تعذر قراءة الملف");
      toast.error("تعذر قراءة الملف");
    };
    reader.readAsDataURL(file);
  };
  // ---------- Lamma maintenance mode ----------
  const [maintenanceTitle, setMaintenanceTitle] = useState("");
  const [maintenanceImageUrl, setMaintenanceImageUrl] = useState<string>("");
  const [maintenanceImagePreview, setMaintenanceImagePreview] = useState<string>("");
  const [maintenanceUploadError, setMaintenanceUploadError] = useState<string>("");
  const maintenanceStatusQuery = trpc.lamma.settings.maintenanceStatus.useQuery(undefined, { refetchInterval: 10000 });
  const maintenanceImageUpload = trpc.lamma.posts.uploadMedia.useMutation({
    onSuccess: (res: { url: string }) => {
      setMaintenanceImageUrl(res.url);
      setMaintenanceUploadError("");
      toast.success("تم رفع صورة الصيانة بنجاح");
    },
    onError: (err: any) => {
      setMaintenanceImagePreview("");
      setMaintenanceUploadError(err.message || "فشل رفع الصورة");
      toast.error(err.message || "فشل رفع الصورة");
    },
  });
  const [maintenancePendingBase64, setMaintenancePendingBase64] = useState<string>("");
  const handleMaintenanceImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMaintenanceUploadError("الملف يجب أن يكون صورة");
      toast.error("الملف يجب أن يكون صورة");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMaintenanceUploadError("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
      toast.error("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
      return;
    }
    setMaintenanceUploadError("");
    const url = URL.createObjectURL(file);
    setMaintenanceImagePreview(url);
    setMaintenanceImageUrl("");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const comma = dataUrl.indexOf(",");
      setMaintenancePendingBase64(dataUrl.slice(comma + 1));
      maintenanceImageUpload.mutate({ base64: dataUrl.slice(comma + 1), mimeType: file.type });
    };
    reader.onerror = () => {
      URL.revokeObjectURL(url);
      setMaintenanceImagePreview("");
      setMaintenanceUploadError("تعذر قراءة الملف");
      toast.error("تعذر قراءة الملف");
    };
    reader.readAsDataURL(file);
  };
  const setMaintenanceMutation = trpc.lamma.settings.setMaintenance.useMutation({
    onSuccess: (_, variables) => {
      maintenanceStatusQuery.refetch();
      toast.success(variables.isActive ? "تم تفعيل وضع الصيانة — لن يتمكن المستخدمون من الدخول لقسم لمة" : "تم إنهاء الصيانة — قسم لمة مفتوح الآن");
    },
    onError: err => toast.error(err.message || "تعذر تحديث حالة الصيانة"),
  });

  const [boostFollowers, setBoostFollowers] = useState(50);
  const [boostLikesPostId, setBoostLikesPostId] = useState<number>(0);
  const [boostLikesCount, setBoostLikesCount] = useState(50);

  // ---- Selection state for bulk actions ----
  const [selectedPostIds, setSelectedPostIds] = useState<number[]>([]);
  const [selectedCommentIds, setSelectedCommentIds] = useState<number[]>([]);

  const avatarUpload = trpc.lamma.posts.uploadMedia.useMutation({
    onSuccess: (res: { url: string }) => {
      setEditAvatarUrl(res.url);
      setEditAvatarError("");
      toast.success("تم رفع الصورة الشخصية");
    },
    onError: (err: any) => {
      setEditAvatarPreview("");
      setEditAvatarError(err.message || "فشل رفع الصورة");
      toast.error(err.message || "فشل رفع الصورة");
    },
  });
  const handleEditAvatarUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setEditAvatarError("الملف يجب أن يكون صورة");
      toast.error("الملف يجب أن يكون صورة");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setEditAvatarError("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
      toast.error("حجم الصورة يجب ألا يتجاوز 5 ميغابايت");
      return;
    }
    setEditAvatarError("");
    const url = URL.createObjectURL(file);
    setEditAvatarPreview(url);
    setEditAvatarUrl("");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const comma = dataUrl.indexOf(",");
      avatarUpload.mutate({ base64: dataUrl.slice(comma + 1), mimeType: file.type });
    };
    reader.onerror = () => {
      URL.revokeObjectURL(url);
      setEditAvatarPreview("");
      setEditAvatarError("تعذر قراءة الملف");
      toast.error("تعذر قراءة الملف");
    };
    reader.readAsDataURL(file);
  };
  const updateOfficialMutation = trpc.lamma.admin.adminUpdateOfficialProfile.useMutation({
    onSuccess: () => {
      toast.success("تم تحديث بيانات الحساب الرسمي — يظهر التحديث فورًا في قسم لمة");
      setEditAvatarPreview("");
      refreshAll();
    },
    onError: err => toast.error(err.message),
  });
  const adminCreatePostMutation = trpc.lamma.admin.adminCreatePost.useMutation({
    onSuccess: () => {
      toast.success("تم النشر باسم الحساب الرسمي في لمة");
      setPostText("");
      setPostImageUrl("");
      officialPostsQuery.refetch();
      refreshAll();
    },
    onError: err => toast.error(err.message),
  });
  const adminFollowMutation = trpc.lamma.admin.adminFollowForOfficial.useMutation({
    onSuccess: data => { toast.success(`أُضيف ${data.added} متابعًا للحساب الرسمي`); refreshAll(); },
    onError: err => toast.error(err.message),
  });
  const adminLikeMutation = trpc.lamma.admin.adminLikeForOfficial.useMutation({
    onSuccess: data => { toast.success(`أُضيف ${data.added} إعجابًا`); refreshAll(); },
    onError: err => toast.error(err.message),
  });
  const refreshAll = () => {
    usersQuery.refetch();
    postsQuery.refetch();
    commentsQuery.refetch();
    reportsQuery.refetch();
    bannedQuery.refetch();
  };

  const banMutation = trpc.lamma.admin.banUser.useMutation({ onSuccess: () => { toast.success("تم حظر المستخدم"); refreshAll(); } });
  const unbanMutation = trpc.lamma.admin.unbanUser.useMutation({ onSuccess: () => { toast.success("تم رفع الحظر"); refreshAll(); } });
  const manageMutation = trpc.lamma.admin.adminManageUser.useMutation({
    onSuccess: () => { toast.success("تم تحديث الحساب"); refreshAll(); },
  });
  const deletePostMutation = trpc.lamma.admin.deletePost.useMutation({ onSuccess: () => { toast.success("تم حذف المنشور"); refreshAll(); } });
  const bulkDeletePostsMutation = trpc.lamma.admin.bulkDeletePosts.useMutation({
    onSuccess: () => {
      toast.success("تم حذف المنشورات المحددة");
      setSelectedPostIds([]);
      refreshAll();
    },
    onError: (err: any) => toast.error(err.message),
  });
  const deleteCommentMutation = trpc.lamma.admin.deleteComment.useMutation({ onSuccess: () => { toast.success("تم حذف التعليق"); refreshAll(); } });
  const bulkDeleteCommentsMutation = trpc.lamma.admin.bulkDeleteComments.useMutation({
    onSuccess: () => {
      toast.success("تم حذف التعليقات المحددة");
      setSelectedCommentIds([]);
      refreshAll();
    },
    onError: (err: any) => toast.error(err.message),
  });
  const resolveReportMutation = trpc.lamma.admin.resolveReport.useMutation({
    onSuccess: () => { toast.success("تم تحديث حالة البلاغ"); refreshAll(); },
  });
  // Reveal official account login data (username + new generated password shown once)
  const [revealDialogOpen, setRevealDialogOpen] = useState(false);
  const [revealData, setRevealData] = useState<{ username: string; displayName: string; newPassword: string } | null>(null);
  const [revealCopied, setRevealCopied] = useState<string | null>(null);
  // Admin login reveal uses a query (server returns the password exactly once)
  const revealLoginQuery = trpc.lamma.admin.adminRevealOwnerLogin.useQuery({ targetId: officialTargetId ?? undefined }, { enabled: false, retry: false, refetchOnWindowFocus: false, staleTime: 0 });
  const requestRevealLogin = () => {
    setRevealData(null);
    setRevealCopied(null);
    setRevealDialogOpen(true);
    revealLoginQuery.refetch().then(res => {
      if (res.error) {
        toast.error(`فشل إظهار بيانات الدخول: ${res.error.message}`);
        setRevealDialogOpen(false);
      } else if (res.data) {
        setRevealData(res.data);
      }
    });
  };
  const copyRevealValue = (value: string, field: "username" | "password") => {
    navigator.clipboard.writeText(value).then(() => {
      setRevealCopied(field);
      setTimeout(() => setRevealCopied(null), 2000);
      toast.success("تم النسخ");
    });
  };
  useEffect(() => { setReportsPage(1); }, [reportsStatus]);

  // Reset pagination and clear selection when switching sections or changing filters
  useEffect(() => { setUsersPage(1); }, [usersSearch]);
  useEffect(() => { setUsersPage(1); }, [usersVerified]);
  useEffect(() => { 
    setPostsPage(1);
    setSelectedPostIds([]);
  }, [postsSearch]);
  useEffect(() => { 
    setCommentsPage(1);
    setSelectedCommentIds([]);
  }, [commentsSearch]);

  // Clear selection when page changes to prevent accidental deletion of off-screen items
  useEffect(() => { setSelectedPostIds([]); }, [postsPage]);
  useEffect(() => { setSelectedCommentIds([]); }, [commentsPage]);
  useEffect(() => {
    setSelectedPostIds([]);
    setSelectedCommentIds([]);
  }, [section]);
  // Default the official target to the first gold account once loaded
  useEffect(() => {
    if (officialTargetId === null && officialUsersQuery.data?.officials?.length) {
      setOfficialTargetId(officialUsersQuery.data.officials[0].id);
    }
  }, [officialTargetId, officialUsersQuery.data]);
  // Fill the selected official account's edit fields when it changes (must be at component level — never inside JSX branches)
  useEffect(() => {
    if (section !== "official" || !officialTargetId) return;
    const officialUser = usersQuery.data?.users.find(u => u.id === officialTargetId) ?? null;
    if (!officialUser) return;
    setEditDisplayName(officialUser.displayName ?? "");
    setEditBio(officialUser.bio ?? "");
    setEditAvatarPreview(officialUser.avatarUrl ?? "");
    setEditAvatarUrl(officialUser.avatarUrl ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, officialTargetId, usersQuery.data, usersQuery.isFetching]);
  return (
    <motion.div
      key="lamma"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="bg-[#1a1d5a] border border-[#FFD015]/20 rounded-2xl p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <UsersPlus className="w-6 h-6 text-[#FFD015]" />
            <div>
              <h3 className="text-xl font-black text-white">إدارة قسم لمة</h3>
              <p className="text-xs text-white/45 mt-1">المستخدمون والمنشورات والتعليقات والبلاغات والحظر</p>
            </div>
          </div>
          <button
            onClick={refreshAll}
            className="rounded-full border border-[#FFD015]/40 bg-[#FFD015]/10 px-4 py-2 text-xs font-black text-[#FFD015] transition hover:bg-[#FFD015]/20 active:scale-[0.97]"
          >
            تحديث الآن
          </button>
        </div>

        {/* Section tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {([
            { id: "users", label: "المستخدمون", icon: Users },
            { id: "posts", label: "المنشورات", icon: FileText },
            { id: "comments", label: "التعليقات", icon: MessageCircle },
            { id: "reports", label: "البلاغات", icon: ShieldAlert },
            { id: "banned", label: "المحظورون", icon: XCircle },
            { id: "official", label: `الحسابات الرسمية (${officialUsersQuery.data?.officials?.length ?? "..."})`, icon: Crown },
            { id: "adrequests", label: "طلبات الإعلانات", icon: Megaphone },
            { id: "auditlog", label: "سجل العمليات", icon: History },
            { id: "maintenance", label: "الصيانة", icon: Construction },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setSection(id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                section === id
                  ? "bg-[#FFD015] text-[#0f1130] shadow-lg shadow-[#FFD015]/20"
                  : "bg-white/5 text-white/50 border border-white/10 hover:bg-white/10"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {section === "users" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <input
                value={usersSearch}
                onChange={e => setUsersSearch(e.target.value)}
                placeholder="ابحث بالاسم أو اسم المستخدم أو البريد..."
                className="flex-1 min-w-[240px] rounded-xl border border-white/10 bg-[#0f1130] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
              />
              <select
                value={usersVerified}
                onChange={e => setUsersVerified(e.target.value as typeof usersVerified)}
                className="rounded-xl border border-white/10 bg-[#0f1130] px-4 py-2.5 text-sm text-white outline-none transition focus:border-[#FFD015]/50 [&>option]:bg-[#0f1130]"
                title="تصفية حسب علامة التوثيق"
              >
                <option value="all">كل علامات التوثيق</option>
                <option value="bronze">برونزية</option>
                <option value="silver">فضية</option>
                <option value="blue">زرقاء</option>
                <option value="gold">ذهبية</option>
              </select>
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                onClick={() => confirmAction("حظر جميع المستخدمين", `سيُحظر جميع المستخدمين (${usersQuery.data?.total ?? 0}) فورًا ولن يتمكنوا من استخدام لمة. هل أنت متأكد؟`, () => bulkBanMutation.mutate({ action: "ban" }))}
                disabled={bulkBanMutation.isPending || usersQuery.data?.total === 0}
                className="rounded-full border border-red-400/40 bg-red-400/10 px-4 py-1.5 text-xs font-black text-red-300 transition hover:bg-red-400/20 active:scale-[0.97] disabled:opacity-40"
              >
                حظر جميع المستخدمين
              </button>
              <button
                onClick={() => confirmAction("رفع الحظر عن جميع المستخدمين", `سيُرفع الحظر عن جميع المستخدمين المحظورين فورًا. هل أنت متأكد؟`, () => bulkBanMutation.mutate({ action: "unban" }))}
                disabled={bulkBanMutation.isPending}
                className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-1.5 text-xs font-black text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.97] disabled:opacity-40"
              >
                رفع الحظر عن الجميع
              </button>
              {bulkBanMutation.isPending && (
                <span className="text-xs text-[#FFD015]">جارٍ التنفيذ...</span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-300/70">
                <ShieldCheck size={10} />
                سياسة صارمة: لا يُحذف أي مستخدم نهائيًا — فقط حظر/رفع حظر ويُسجل في سجل العمليات
              </span>
            </div>
            <div className="overflow-x-auto">
              {usersQuery.isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-white/5" />
              ) : !usersQuery.data?.users?.length ? (
                <p className="text-center py-10 text-white/40">لا يوجد مستخدمون في لمة بعد</p>
              ) : (
                <>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-white/40">
                        <th className="py-2 text-right">المستخدم</th>
                        <th className="py-2 text-right">البريد</th>
                        <th className="py-2 text-right">كلمة السر (hash)</th>
                        <th className="py-2 text-right">التوثيق</th>
                        <th className="py-2 text-right">التاريخ</th>
                        <th className="py-2 text-right">إجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usersQuery.data.users.map(u => (
                        <tr key={u.id} className="border-b border-white/5 text-white/80">
                          <td className="py-2.5">
                            <div className="font-bold">{u.displayName}</div>
                            <div className="text-[11px] text-white/35">@{u.username}</div>
                          </td>
                          <td className="py-2.5">{u.email}</td>
                          <td className="py-2.5 font-mono text-[11px] text-white/30 select-all">{u.passwordHash}</td>
                          <td className="py-2.5">
                            <div className="flex items-center gap-2">
                              {u.verified === "gold" && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#FFD015]/50 bg-[#FFD015]/10 px-2 py-0.5 text-[11px] font-black text-[#FFD015]" title="توثيق ذهبي">
                                  <Crown className="w-3 h-3" /> ذهبي
                                </span>
                              )}
                              {u.verified === "blue" && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-400/10 px-2 py-0.5 text-[11px] font-black text-sky-300" title="توثيق أزرق">
                                  <BadgeCheck className="w-3 h-3" /> أزرق
                                </span>
                              )}
                              {u.verified === "bronze" && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#cd7f32]/50 bg-[#cd7f32]/10 px-2 py-0.5 text-[11px] font-black text-[#e0a06c]" title="توثيق برونزي">
                                  <BadgeCheck className="w-3 h-3" /> برونزي
                                </span>
                              )}
                              {(!u.verified || u.verified === "none") && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/40">
                                  بدون
                                </span>
                              )}
                              <select
                                value={u.verified ?? "none"}
                                onChange={e => manageMutation.mutate({ userId: u.id, verified: e.target.value as "none" | "bronze" | "blue" | "gold" })}
                                className="rounded-lg border border-white/10 bg-[#0f1130] px-2 py-1 text-xs text-white [&>option]:bg-[#0f1130]"
                              >
                                <option value="none">بدون</option>
                                <option value="bronze">برونزي</option>
                                <option value="blue">أزرق</option>
                                <option value="gold">ذهبي</option>
                              </select>
                            </div>
                          </td>
                          <td className="py-2.5 text-[11px] text-white/35 whitespace-nowrap">{new Date(u.createdAt).toLocaleString("ar-IQ")}</td>
                          <td className="py-2.5">
                            {u.isBanned ? (
                              <button
                                onClick={() => confirmAction("رفع الحظر", `رفع الحظر عن المستخدم @${u.username}؟`, () => unbanMutation.mutate({ userId: u.id }))}
                                className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-xs font-black text-emerald-300 transition active:scale-[0.97]"
                              >
                                رفع الحظر
                              </button>
                            ) : (
                              <button
                                onClick={() => confirmAction("حظر المستخدم", `سيُحظر المستخدم @${u.username} ولن يتمكن من استخدام لمة. هل أنت متأكد؟`, () => banMutation.mutate({ userId: u.id }))}
                                className="rounded-full border border-red-400/40 bg-red-400/10 px-3 py-1 text-xs font-black text-red-300 transition active:scale-[0.97]"
                              >
                                حظر
                              </button>
                            )}
                          </td>
                          <td className="py-2.5 text-[10px] text-emerald-300/60">
                            محمي: لا حذف نهائي
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <AdminPagination
                    page={usersPage}
                    totalPages={usersQuery.data.totalPages}
                    total={usersQuery.data.total}
                    onPageChange={setUsersPage}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {section === "posts" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <input
                  value={postsSearch}
                  onChange={e => setPostsSearch(e.target.value)}
                  placeholder="ابحث بمنشورات مستخدم معين (بالاسم أو @اسم المستخدم)..."
                  className="w-full rounded-xl border border-white/10 bg-[#0f1130] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (selectedPostIds.length === postsQuery.data?.posts?.length) setSelectedPostIds([]);
                    else setSelectedPostIds(postsQuery.data?.posts?.map(p => p.post.id) ?? []);
                  }}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-black text-white/70 transition hover:bg-white/10"
                >
                  {selectedPostIds.length === (postsQuery.data?.posts?.length ?? 0) && selectedPostIds.length > 0 ? "إلغاء تحديد الكل" : "تحديد الكل"}
                </button>
                {selectedPostIds.length > 0 && (
                  <button
                    onClick={() => confirmAction("حذف المنشورات المحددة", `هل أنت متأكد من حذف ${selectedPostIds.length} منشورًا نهائيًا؟`, () => bulkDeletePostsMutation.mutate({ postIds: selectedPostIds }))}
                    className="flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2 text-xs font-black text-white transition hover:bg-red-600 active:scale-[0.97]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف المحدد ({selectedPostIds.length})
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-3">
              {postsQuery.isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-white/5" />
              ) : !postsQuery.data?.posts?.length ? (
                <p className="text-center py-10 text-white/40">لا توجد منشورات بعد</p>
              ) : (
                <>
                  {postsQuery.data.posts.map(({ post, username, displayName }) => (
                    <div
                      key={post.id}
                      className={"rounded-xl border transition " + (selectedPostIds.includes(post.id) ? "border-[#FFD015]/50 bg-[#FFD015]/5" : "border-white/10 bg-[#0f1130]")}
                      onClick={() => {
                        if (selectedPostIds.includes(post.id)) setSelectedPostIds(prev => prev.filter(id => id !== post.id));
                        else setSelectedPostIds(prev => [...prev, post.id]);
                      }}
                    >
                      <div className="flex items-start gap-3 p-4 cursor-pointer">
                        <div className="mt-1">
                          <input
                            type="checkbox"
                            checked={selectedPostIds.includes(post.id)}
                            onChange={() => {}} // Handled by div onClick
                            className="h-4 w-4 accent-[#FFD015]"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-black text-[#FFD015]">@{username} • {displayName}</p>
                              <p className="mt-1 text-sm text-white/80 whitespace-pre-wrap">{post.text ?? "(بدون نص)"}</p>
                              {post.imageUrl && (
                                <img src={post.imageUrl} alt="" className="mt-2 h-32 w-auto rounded-lg object-cover" />
                              )}
                              <p className="mt-1 text-[11px] text-white/30">{new Date(post.createdAt).toLocaleString("ar-IQ")}</p>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                confirmAction("حذف المنشور", `حذف منشور @${username} نهائيًا؟`, () => deletePostMutation.mutate({ postId: post.id }));
                              }}
                              className="rounded-full border border-red-400/40 bg-red-400/10 p-2 text-red-300 transition hover:bg-red-400/20 active:scale-[0.97]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  <AdminPagination
                    page={postsPage}
                    totalPages={postsQuery.data.totalPages}
                    total={postsQuery.data.total}
                    onPageChange={setPostsPage}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {section === "comments" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <input
                  value={commentsSearch}
                  onChange={e => setCommentsSearch(e.target.value)}
                  placeholder="ابحث بتعليقات مستخدم معين (بالاسم أو @اسم المستخدم)..."
                  className="w-full rounded-xl border border-white/10 bg-[#0f1130] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (selectedCommentIds.length === commentsQuery.data?.comments?.length) setSelectedCommentIds([]);
                    else setSelectedCommentIds(commentsQuery.data?.comments?.map(c => c.comment.id) ?? []);
                  }}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-black text-white/70 transition hover:bg-white/10"
                >
                  {selectedCommentIds.length === (commentsQuery.data?.comments?.length ?? 0) && selectedCommentIds.length > 0 ? "إلغاء تحديد الكل" : "تحديد الكل"}
                </button>
                {selectedCommentIds.length > 0 && (
                  <button
                    onClick={() => confirmAction("حذف التعليقات المحددة", `هل أنت متأكد من حذف ${selectedCommentIds.length} تعليقًا نهائيًا؟`, () => bulkDeleteCommentsMutation.mutate({ commentIds: selectedCommentIds }))}
                    className="flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2 text-xs font-black text-white transition hover:bg-red-600 active:scale-[0.97]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف المحدد ({selectedCommentIds.length})
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-3">
              {commentsQuery.isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-white/5" />
              ) : !commentsQuery.data?.comments?.length ? (
                <p className="text-center py-10 text-white/40">لا توجد تعليقات بعد</p>
              ) : (
                <>
                  {commentsQuery.data.comments.map(({ comment, username }) => (
                    <div
                      key={comment.id}
                      className={"rounded-xl border transition " + (selectedCommentIds.includes(comment.id) ? "border-[#FFD015]/50 bg-[#FFD015]/5" : "border-white/10 bg-[#0f1130]")}
                      onClick={() => {
                        if (selectedCommentIds.includes(comment.id)) setSelectedCommentIds(prev => prev.filter(id => id !== comment.id));
                        else setSelectedCommentIds(prev => [...prev, comment.id]);
                      }}
                    >
                      <div className="flex items-start gap-3 p-4 cursor-pointer">
                        <div className="mt-1">
                          <input
                            type="checkbox"
                            checked={selectedCommentIds.includes(comment.id)}
                            onChange={() => {}} // Handled by div onClick
                            className="h-4 w-4 accent-[#FFD015]"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-black text-[#FFD015]">@{username}</p>
                              <p className="mt-1 text-sm text-white/80">{comment.text}</p>
                              <p className="mt-1 text-[11px] text-white/30">{new Date(comment.createdAt).toLocaleString("ar-IQ")}</p>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                confirmAction("حذف التعليق", `حذف تعليق @${username} نهائيًا؟`, () => deleteCommentMutation.mutate({ commentId: comment.id }));
                              }}
                              className="rounded-full border border-red-400/40 bg-red-400/10 p-2 text-red-300 transition hover:bg-red-400/20 active:scale-[0.97]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  <AdminPagination
                    page={commentsPage}
                    totalPages={commentsQuery.data.totalPages}
                    total={commentsQuery.data.total}
                    onPageChange={setCommentsPage}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {section === "reports" && (
          <div>
            <div className="mb-4 flex items-center gap-2">
              <span className="text-xs font-black text-white/60">تصفية حسب الحالة:</span>
              <select
                value={reportsStatus}
                onChange={e => setReportsStatus(e.target.value as "all" | "open" | "reviewed" | "resolved")}
                className="rounded-lg border border-white/10 bg-[#1a1d5a] px-3 py-1.5 text-xs text-white"
              >
                <option value="all">الكل</option>
                <option value="open">جديد</option>
                <option value="reviewed">قيد المراجعة</option>
                <option value="resolved">مُعالج</option>
              </select>
            </div>
            <div className="space-y-3">
              {reportsQuery.isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-white/5" />
              ) : !reportsQuery.data?.reports?.length ? (
                <p className="text-center py-10 text-white/40">لا توجد بلاغات بعد</p>
              ) : (
                <>
                  {reportsQuery.data.reports.map(({ report, reporterUsername, reportedUsername }) => (
                    <div key={report.id} className="rounded-xl border border-white/10 bg-[#0f1130] p-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-black text-white/80">@{reporterUsername ?? "غير معروف"}</span>
                        <span className="text-white/30">بلّغ عن</span>
                        <span className="font-black text-white/80">@{reportedUsername ?? "محتوى"}</span>
                        <span className={`rounded-full px-2.5 py-0.5 font-black ${
                          report.status === "open" ? "bg-red-400/15 text-red-300 border border-red-400/30"
                            : report.status === "reviewed" ? "bg-[#FFD015]/15 text-[#FFD015] border border-[#FFD015]/30"
                            : "bg-emerald-400/15 text-emerald-300 border border-emerald-400/30"
                        }`}>
                          {report.status === "open" ? "جديد" : report.status === "reviewed" ? "قيد المراجعة" : "تمت المعالجة"}
                        </span>
                      </div>
                      {report.reason && <p className="mt-2 text-sm text-white/70">{report.reason}</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <select
                          value={report.status}
                          onChange={e => resolveReportMutation.mutate({ reportId: report.id, status: e.target.value as "open" | "reviewed" | "resolved" })}
                          className="rounded-lg border border-white/10 bg-[#1a1d5a] px-3 py-1.5 text-xs text-white"
                        >
                          <option value="open">جديد</option>
                          <option value="reviewed">قيد المراجعة</option>
                          <option value="resolved">مُعالج</option>
                        </select>
                        {report.reportedUserId && (
                          <button
                            onClick={() => confirmAction("حظر المستخدم", `حظر المستخدم المُبلَّغ عنه @${reportedUsername ?? ""} نهائيًا؟`, () => banMutation.mutate({ userId: report.reportedUserId! }))}
                            className="rounded-full border border-red-400/40 bg-red-400/10 px-3 py-1.5 text-xs font-black text-red-300 transition active:scale-[0.97]"
                          >
                            حظر المستخدم المُبلَّغ عنه
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  <AdminPagination
                    page={reportsPage}
                    totalPages={reportsQuery.data.totalPages}
                    total={reportsQuery.data.total}
                    onPageChange={setReportsPage}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* Official CPlus TV account management */}
        {section === "official" && (
          <div className="space-y-6">
            {/* Edit official account profile */}
            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex items-center gap-2">
                <UserCog className="w-5 h-5 text-[#FFD015]" />
                <h4 className="font-black text-[#FFD015]">تعديل بيانات الحساب الرسمي</h4>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <select
                  value={officialTargetId ?? ""}
                  onChange={e => setOfficialTargetId(Number(e.target.value))}
                  className="rounded-xl border border-[#FFD015]/40 bg-[#0a0c24] px-3 py-2 text-sm font-black text-[#FFD015] outline-none"
                >
                  {(officialUsersQuery.data?.officials ?? []).map(o => (
                    <option key={o.id} value={o.id}>
                      @{o.username} — {o.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mb-3 text-xs text-white/50">تعديل اسم العرض والنبذة والصورة الشخصية للحساب الذهبي المختار — يظهر التحديث فورًا في قسم لمة</p>
                  <div className="flex flex-wrap items-center gap-4">
                    {editAvatarPreview ? (
                      <img src={editAvatarPreview} alt="معاينة الصورة الشخصية" className="h-16 w-16 rounded-full border-2 border-[#FFD015]/50 object-cover" />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-[#FFD015]/40 bg-[#0a0c24] text-xl font-black text-[#FFD015]/60">C</div>
                    )}
                    <label className="cursor-pointer rounded-full border border-dashed border-[#FFD015]/40 bg-[#0a0c24] px-4 py-2 text-xs text-white/60 transition hover:border-[#FFD015]/70">
                      <input type="file" accept="image/*" className="hidden" onChange={e => handleEditAvatarUpload(e.target.files?.[0] ?? undefined)} />
                      {editAvatarPreview ? "تغيير الصورة" : "رفع صورة شخصية"}
                    </label>
                    {avatarUpload.isPending && <span className="text-[11px] text-[#FFD015]">جارٍ الرفع...</span>}
                    {editAvatarError && <p className="text-[11px] text-red-400">{editAvatarError}</p>}
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <input
                      value={editDisplayName}
                      onChange={e => setEditDisplayName(e.target.value)}
                      placeholder="اسم العرض (مثل: قناة سي بلس الفضائية)"
                      className="w-full rounded-xl border border-white/10 bg-[#0a0c24] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
                    />
                    <input
                      value={editBio}
                      onChange={e => setEditBio(e.target.value)}
                      placeholder="النبذة التعريفية (اختياري — حتى 300 حرف)"
                      maxLength={300}
                      className="w-full rounded-xl border border-white/10 bg-[#0a0c24] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
                    />
                  </div>
                  <button
                    onClick={() =>
                      confirmAction("تحديث الحساب الرسمي", `سيتم تحديث اسم العرض والنبذة والصورة الشخصية للحساب الذهبي المحدد. هل أنت متأكد؟`, () =>
                        updateOfficialMutation.mutate({
                          targetId: officialTargetId ?? undefined,
                          displayName: editDisplayName.trim() || undefined,
                          bio: editBio.trim() || undefined,
                          avatarUrl: editAvatarUrl || undefined,
                        }),
                      )
                    }
                    disabled={updateOfficialMutation.isPending || avatarUpload.isPending}
                    className="mt-3 rounded-full bg-gradient-to-l from-[#FFD015] to-[#e6bc10] px-6 py-2.5 text-sm font-black text-[#0f1130] transition hover:shadow-lg hover:shadow-[#FFD015]/20 active:scale-[0.97] disabled:opacity-40"
                  >
                    {updateOfficialMutation.isPending ? "جارٍ التحديث..." : "حفظ التعديلات"}
                  </button>
                </div>
              </div>

            {/* Reveal official account login data */}
            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex items-center gap-2">
                <Key className="w-5 h-5 text-[#FFD015]" />
                <h4 className="font-black text-[#FFD015]">بيانات الدخول للحساب الرسمي</h4>
              </div>
              <p className="mb-4 text-xs text-white/50">
                كلمة المرور مشفرة في قاعدة البيانات ولا يمكن قراءتها نصيًا — الضغط على الزر يولّد كلمة مرور جديدة تُعرض مرة واحدة فقط وتُطبق على الحساب الذهبي المحدد في القائمة أعلاه، وتُوثق العملية في سجل العمليات. ملاحظة: حساب لوحة التحكم نفسها يسجل دخولك عبر Google ولا يحتاج كلمة مرور.
              </p>
              <button
                onClick={requestRevealLogin}
                disabled={revealLoginQuery.isPending || !officialTargetId}
                className="rounded-full border border-[#FFD015]/50 bg-[#FFD015]/10 px-6 py-2.5 text-sm font-black text-[#FFD015] transition hover:bg-[#FFD015]/20 active:scale-[0.97] disabled:opacity-40"
              >
                {revealLoginQuery.isPending ? "جارٍ توليد كلمة المرور..." : "عرض اسم المستخدم وكلمة المرور"}
              </button>
            </div>

            {/* Reveal login data dialog */}
            <Dialog open={revealDialogOpen} onOpenChange={v => { if (!v) setRevealDialogOpen(false); }}>
              <DialogContent className="max-w-md rounded-2xl border-[#FFD015]/40 bg-[#0f1130]">
                <DialogHeader>
                  <DialogTitle className="font-black text-[#FFD015]">بيانات الدخول للحساب الرسمي</DialogTitle>
                </DialogHeader>
                {revealData ? (
                  <div className="space-y-4">
                    <p className="text-xs text-white/55">اسم المستخدم وكلمة المرور للدخول إلى الحساب الذهبي المحدد في قسم لمة. كلمة المرور عُرضت مرة واحدة فقط — احفظها الآن.</p>
                    <div className="rounded-xl border border-white/10 bg-[#0a0c24] p-4">
                      <p className="mb-1 text-[11px] text-white/40">اسم المستخدم</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-white">{revealData.username}</span>
                        <button
                          onClick={() => copyRevealValue(revealData.username, "username")}
                          className="rounded-full border border-[#FFD015]/40 px-3 py-1 text-[11px] font-bold text-[#FFD015] transition hover:bg-[#FFD015]/10 active:scale-[0.97]"
                        >
                          {revealCopied === "username" ? "تم النسخ ✓" : "نسخ"}
                        </button>
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#FFD015]/40 bg-[#FFD015]/5 p-4">
                      <p className="mb-1 text-[11px] text-white/40">كلمة المرور الجديدة</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-black tracking-wider text-white">{revealData.newPassword}</span>
                        <button
                          onClick={() => copyRevealValue(revealData.newPassword, "password")}
                          className="rounded-full border border-[#FFD015]/40 px-3 py-1 text-[11px] font-bold text-[#FFD015] transition hover:bg-[#FFD015]/10 active:scale-[0.97]"
                        >
                          {revealCopied === "password" ? "تم النسخ ✓" : "نسخ"}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-red-300/80">
                      تحذير: كلمة المرور القديمة لم تعد صالحة. أي جلسة دخول قديمة بالحساب الرسمي ستتوقف. الكلمة الجديدة لا تُعرض مرة أخرى.
                    </p>
                  </div>
                ) : (
                  <div className="py-6 text-center text-sm text-white/50">جارٍ التجهيز...</div>
                )}
              </DialogContent>
            </Dialog>

            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex items-center gap-2">
                <Crown className="w-5 h-5 text-[#FFD015]" />
                <h4 className="font-black text-[#FFD015]">النشر باسم الحساب الرسمي (العلامة الذهبية)</h4>
              </div>
              <p className="mb-3 text-xs text-white/50">يظهر المنشور في قسم لمة باسم الحساب الذهبي المحدد في القائمة أعلاه (حساب {(officialUsersQuery.data?.officials ?? []).find(o => o.id === officialTargetId)?.username ?? "..."})</p>
              <textarea
                value={postText}
                onChange={e => setPostText(e.target.value)}
                placeholder="اكتب نص المنشور..."
                rows={3}
                className="w-full rounded-xl border border-white/10 bg-[#0a0c24] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
              />
              <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#FFD015]/40 bg-[#0a0c24] px-4 py-4 text-center transition hover:border-[#FFD015]/70">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => handleOfficialImageUpload(e.target.files?.[0] ?? undefined)}
                />
                {postImagePreview ? (
                  <>
                    <img src={postImagePreview} alt="معاينة الصورة" className="max-h-40 rounded-lg object-contain" />
                    <span className="text-[11px] text-white/40">اضغط لتغيير الصورة</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-6 h-6 text-[#FFD015]/70" />
                    <span className="text-xs text-white/50">اضغط لرفع صورة من جهازك (اختياري — PNG أو JPG حتى 5 ميغابايت)</span>
                  </>
                )}
              </label>
              {officialImageUpload.isPending && (
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-full animate-pulse rounded-full bg-gradient-to-l from-[#FFD015] to-[#e6bc10]" />
                  </div>
                  <span className="text-[11px] text-[#FFD015]">جارٍ رفع الصورة...</span>
                </div>
              )}
              {officialUploadError && <p className="mt-2 text-[11px] text-red-400">{officialUploadError}</p>}
              {postImagePreview && (
                <button
                  type="button"
                  onClick={() => { setPostImagePreview(""); setPostImageUrl(""); }}
                  className="mt-2 text-[11px] text-white/50 underline-offset-2 hover:text-red-400 hover:underline"
                >
                  إزالة الصورة
                </button>
              )}
              <button
                onClick={() => {
                  confirmAction("نشر باسم الحساب الرسمي", "سيُنشر هذا المنشور في لمة باسم الحساب الذهبي المحدد (التوثيق الذهبي). هل أنت متأكد؟", () =>
                    adminCreatePostMutation.mutate({
                      targetId: officialTargetId ?? undefined,
                      text: postText.trim() || undefined,
                      imageUrl: postImageUrl.trim() || null,
                    }),
                  );
                }}
                disabled={(!postText.trim() && !postImagePreview && !postImageUrl) || adminCreatePostMutation.isPending || officialImageUpload.isPending}
                className="mt-3 rounded-full bg-gradient-to-l from-[#FFD015] to-[#e6bc10] px-6 py-2.5 text-sm font-black text-[#0f1130] transition hover:shadow-lg hover:shadow-[#FFD015]/20 active:scale-[0.97] disabled:opacity-40"
              >
                {adminCreatePostMutation.isPending ? "جارٍ النشر..." : officialImageUpload.isPending ? "جارٍ رفع الصورة..." : "نشر في لمة"}
              </button>
            </div>

            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#FFD015]" />
                <h4 className="font-black text-[#FFD015]">زيادة متابعي الحساب الرسمي</h4>
              </div>
              <p className="mb-3 text-xs text-white/50">إضافة متابعين للحساب الذهبي المحدد في القائمة أعلاه (من حسابات وهمية داخلية لا يمكنها تسجيل الدخول)</p>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  value={boostFollowers}
                  onChange={e => setBoostFollowers(Math.max(1, Number(e.target.value) || 1))}
                  className="w-28 rounded-xl border border-white/10 bg-[#0a0c24] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD015]/50"
                />
                <button
                  onClick={() => confirmAction("زيادة المتابعين", `إضافة ${boostFollowers} متابعًا للحساب الذهبي المحدد؟`, () =>
                    adminFollowMutation.mutate({ targetId: officialTargetId ?? undefined, followerCount: boostFollowers }),
                  )}
                  disabled={adminFollowMutation.isPending}
                  className="rounded-full bg-[#FFD015] px-5 py-2 text-sm font-black text-[#0f1130] transition active:scale-[0.97] disabled:opacity-40"
                >
                  {adminFollowMutation.isPending ? "جارٍ الإضافة..." : "أضف المتابعين"}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex items-center gap-2">
                <Heart className="w-5 h-5 text-[#FFD015]" />
                <h4 className="font-black text-[#FFD015]">زيادة التفاعل على منشوراتي</h4>
              </div>
              <p className="mb-3 text-xs text-white/50">إضافة إعجابات لمنشور معين من منشورات الحسابات الذهبية (يُدرج كل منشور تحت حسابه الذهبي تلقائيًا)</p>
              {officialPostsQuery.isLoading ? (
                <div className="h-16 animate-pulse rounded-xl bg-white/5" />
              ) : (
                <div className="space-y-2">
                  {officialPostsQuery.data?.posts?.map(({ post }) => (
                    <div key={post.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#0a0c24] p-3">
                      <div className="flex-1 min-w-[200px]">
                        <p className="text-xs text-white/80 line-clamp-2">{post.text ?? "(منشور صورة فقط)"}</p>
                        <p className="mt-0.5 text-[11px] text-white/35">{new Date(post.createdAt).toLocaleString("ar-IQ")}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={boostLikesPostId === post.id ? boostLikesCount : ""}
                          onFocus={() => setBoostLikesPostId(post.id)}
                          onChange={e => {
                            setBoostLikesPostId(post.id);
                            setBoostLikesCount(Math.max(1, Number(e.target.value) || 1));
                          }}
                          placeholder="العدد"
                          className="w-20 rounded-lg border border-white/10 bg-[#0f1130] px-2 py-1.5 text-xs text-white outline-none focus:border-[#FFD015]/50"
                        />
                        <button
                          onClick={() => confirmAction("زيادة الإعجابات", `إضافة ${boostLikesPostId === post.id ? boostLikesCount : 50} إعجابًا لهذا المنشور؟`, () =>
                            adminLikeMutation.mutate({ postId: post.id, likeCount: boostLikesPostId === post.id ? boostLikesCount : 50 }),
                          )}
                          disabled={adminLikeMutation.isPending}
                          className="rounded-full border border-[#FFD015]/40 bg-[#FFD015]/10 px-3 py-1.5 text-xs font-black text-[#FFD015] transition active:scale-[0.97] disabled:opacity-40"
                        >
                          {adminLikeMutation.isPending ? "جارٍ..." : "أضف الإعجابات"}
                        </button>
                      </div>
                    </div>
                  ))}
                  {!officialPostsQuery.data?.posts?.length && <p className="py-6 text-center text-xs text-white/40">لا توجد منشورات للحساب الرسمي بعد — انشر أعلاه أولًا</p>}
                </div>
              )}
            </div>
          </div>
        )}

        {section === "adrequests" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Megaphone className="w-5 h-5 text-[#FFD015]" /><h3 className="font-black text-[#FFD015]">طلبات الإعلانات التجارية</h3></div>
                <select value={adReviewStatus} onChange={e => setAdReviewStatus(e.target.value as typeof adReviewStatus)} className="rounded-lg border border-white/10 bg-[#0b0e30] px-3 py-2 text-xs text-white outline-none">
                  <option value="all">كل الحالات ({adRequestsQuery.data?.counts?.all ?? 0})</option><option value="pending">قيد المراجعة ({adRequestsQuery.data?.counts?.pending ?? 0})</option><option value="approved">معتمدة ({adRequestsQuery.data?.counts?.approved ?? 0})</option><option value="rejected">مرفوضة ({adRequestsQuery.data?.counts?.rejected ?? 0})</option><option value="expired">منتهية ({adRequestsQuery.data?.counts?.expired ?? 0})</option>
                </select>
              </div>
              <p className="mb-4 text-xs text-white/50">
                يقدمها أصحاب العلامة الزرقاء (مشاريع، مهرجانات، فعاليات). عند الاعتماد يُنشر الإعلان في الموقع الكامل لمدة محددة ثم ينتهي تلقائيًا.
              </p>
              {adRequestsQuery.isLoading ? (
                <p className="py-6 text-center text-xs text-white/40">جارٍ التحميل...</p>
              ) : !adRequestsQuery.data?.items?.length ? (
                <p className="py-6 text-center text-xs text-white/40">لا توجد طلبات إعلانات حاليًا</p>
              ) : (
                <ul className="space-y-3">
                  {adRequestsQuery.data.items.map(r => {
                    const isPending = r.request.status === "pending";
                    const isApproved = r.request.status === "approved";
                    const isRejected = r.request.status === "rejected";
                    const isExpired = r.request.status === "expired";
                    return (
                      <li key={r.request.id} className="rounded-xl border border-white/10 bg-[#161840] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {r.request.imageUrl && (
                              <img src={r.request.imageUrl} alt="صورة الإعلان" className="h-20 w-20 rounded-lg border border-white/10 object-cover" />
                            )}
                            <div>
                              <p className="font-bold text-white">{r.request.projectName}</p>
                              <p className="mt-1 text-xs text-white/55 leading-relaxed">{r.request.body}</p>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-white/40">
                                <span className="flex items-center gap-1">
                                  <img src={r.user.avatarUrl || "/media/default-avatar.png"} alt="" className="h-5 w-5 rounded-full object-cover" />
                                  @{r.user.username}
                                  {r.user.verified === "silver" && <span className="mr-1 text-[#c0c0c0]">◆</span>}
                                  {r.user.verified === "blue" && <span className="mr-1 text-[#3b82f6]">◆</span>}
                                  {r.user.verified === "gold" && <span className="mr-1 text-[#ffd015]">◆</span>}
                                </span>
                                <span>المدة: {r.durationLabel}</span>
                                {isApproved && r.request.expiresAt && (
                                  <span>ينتهي: {new Date(r.request.expiresAt).toLocaleString("ar-IQ")}</span>
                                )}
                                {(isApproved || isExpired) && (
                                  <span className="flex items-center gap-1 rounded-full bg-[#222590]/40 px-2 py-0.5 text-[11px] font-black text-[#FFD015]">
                                    <Eye className="w-3 h-3" />
                                    {r.adViews ?? 0} مشاهدة
                                  </span>
                                )}
                              </div>
                              {isApproved && (
                                <span className="mt-1 inline-block rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-black text-emerald-300">✅ معتمد — يظهر في الموقع</span>
                              )}
                              {isRejected && <span className="mt-1 inline-block rounded-full bg-red-400/15 px-2 py-0.5 text-[10px] font-black text-red-300">❌ مرفوض</span>}
                              {isExpired && <span className="mt-1 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-black text-white/50">⌛ منتهي المدة — أُخفي تلقائيًا</span>}
                              <details className="mt-3 rounded-lg border border-white/10 bg-black/10 px-3 py-2">
                                <summary className="cursor-pointer text-[11px] font-bold text-white/55">سجل المراجعة ({r.reviewHistory?.length ?? 0})</summary>
                                <div className="mt-2 space-y-1.5">
                                  {(r.reviewHistory ?? []).length === 0 ? <p className="text-[10px] text-white/35">لا توجد انتقالات مسجلة بعد</p> : (r.reviewHistory ?? []).map(event => <div key={event.id} className="flex flex-wrap items-center gap-1.5 text-[10px] text-white/50"><span className="font-bold text-white/70">{event.fromStatus} ← {event.toStatus}</span><span>{event.positionKey ? `• ${event.positionKey}` : ""}</span><span>{new Date(event.createdAt).toLocaleString("ar-IQ")}</span>{event.note && <span>• {event.note}</span>}</div>)}
                                </div>
                              </details>
                            </div>
                          </div>
                          {isPending && (
                            <div className="flex flex-wrap gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-white/40">الموضع:</span>
                                <select
                                  id={`ad-pos-${r.request.id}`}
                                  className="rounded-lg border border-white/10 bg-[#0f1130] px-2 py-1.5 text-[11px] text-white outline-none"
                                  defaultValue="top"
                                >
                                  <option value="top">أعلى الموقع</option>
                                  <option value="mid">منتصف (تحت البث)</option>
                                  <option value="bottom">أسفل الموقع</option>
                                </select>
                              </div>
                              <button
                                onClick={() => {
                                  const sel = document.getElementById(`ad-pos-${r.request.id}`) as HTMLSelectElement;
                                  confirmAction(
                                    "اعتماد الإعلان",
                                    `سيُنشر إعلان «${r.request.projectName}» في الموقع الكامل لمدة ${r.durationLabel} من ${(sel?.value === "top" ? "أعلى" : sel?.value === "mid" ? "منتصف" : "أسفل")} الموقع. هل أنت متأكد؟`,
                                    () => adApproveMutation.mutate({ requestId: r.request.id, positionKey: (sel?.value ?? "top") as "top" | "mid" | "bottom" }),
                                  );
                                }}
                                disabled={adApproveMutation.isPending}
                                className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-1.5 text-xs font-black text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.97] disabled:opacity-40"
                              >
                                اعتماد ونشر
                              </button>
                              <button
                                onClick={() => confirmAction("رفض الطلب", `سيُرفض طلب إعلان «${r.request.projectName}» ويُشعَر المالك. هل أنت متأكد؟`, () => adRejectMutation.mutate({ requestId: r.request.id }))}
                                disabled={adRejectMutation.isPending}
                                className="rounded-full border border-red-400/40 bg-red-400/10 px-4 py-1.5 text-xs font-black text-red-300 transition hover:bg-red-400/20 active:scale-[0.97] disabled:opacity-40"
                              >
                                رفض
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {section === "maintenance" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Construction className="w-5 h-5 text-[#FFD015]" />
                  <h4 className="font-black text-[#FFD015]">وضع الصيانة لقسم لمة</h4>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-black ${
                    maintenanceStatusQuery.data?.isActive
                      ? "bg-red-500/20 text-red-300 border border-red-400/40"
                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                  }`}
                >
                  {maintenanceStatusQuery.isLoading ? "..." : maintenanceStatusQuery.data?.isActive ? "الصيانة مفعّلة — القسم مغلق" : "القسم مفتوح"}
                </span>
              </div>
              <p className="mb-4 text-xs text-white/50">
                عند تفعيل وضع الصيانة، تظهر للمستخدمين شاشة تُغلق قسم لمة بالكامل حتى تنتهي الصيانة وتعيد فتح القسم يدويًا. الصورة والعنوان اختياريان.
              </p>

              <input
                value={maintenanceTitle}
                onChange={e => setMaintenanceTitle(e.target.value)}
                placeholder="عنوان الصيانة (مثال: لمة تحت التطوير — تحديث قريبًا)..."
                className="w-full rounded-xl border border-white/10 bg-[#0a0c24] px-4 py-2.5 text-sm text-white placeholder-white/35 outline-none transition focus:border-[#FFD015]/50"
              />

              <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#FFD015]/40 bg-[#0a0c24] px-4 py-4 text-center transition hover:border-[#FFD015]/70">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => handleMaintenanceImageUpload(e.target.files?.[0] ?? undefined)}
                />
                {maintenanceImagePreview ? (
                  <>
                    <img src={maintenanceImagePreview} alt="معاينة صورة الصيانة" className="max-h-40 rounded-lg object-contain" />
                    <span className="text-[11px] text-white/40">اضغط لتغيير الصورة</span>
                  </>
                ) : maintenanceStatusQuery.data?.imageUrl ? (
                  <>
                    <img src={maintenanceStatusQuery.data.imageUrl} alt="صورة الصيانة الحالية" className="max-h-40 rounded-lg object-contain" />
                    <span className="text-[11px] text-white/40">صورة الصيانة الحالية — اضغط لتغييرها</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-6 h-6 text-[#FFD015]/70" />
                    <span className="text-xs text-white/50">اضغط لرفع صورة إعلان الصيانة من جهازك (اختياري — PNG أو JPG حتى 5 ميغابايت)</span>
                  </>
                )}
              </label>
              {maintenanceImageUpload.isPending && (
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-full animate-pulse rounded-full bg-gradient-to-l from-[#FFD015] to-[#e6bc10]" />
                  </div>
                  <span className="text-[11px] text-[#FFD015]">جارٍ رفع الصورة...</span>
                </div>
              )}
              {maintenanceUploadError && <p className="mt-2 text-[11px] text-red-400">{maintenanceUploadError}</p>}
              {maintenanceImagePreview && (
                <button
                  type="button"
                  onClick={() => { setMaintenanceImagePreview(""); setMaintenanceImageUrl(""); }}
                  className="mt-2 text-[11px] text-white/50 underline-offset-2 hover:text-red-400 hover:underline"
                >
                  إزالة الصورة قبل الحفظ
                </button>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={() =>
                    confirmAction(
                      "تفعيل وضع الصيانة",
                      "سيُغلق قسم لمة بالكامل عن جميع المستخدمين وستظهر لهم شاشة الصيانة. هل أنت متأكد؟",
                      () => {
                        const base64 = maintenancePendingBase64 || undefined;
                        setMaintenancePendingBase64("");
                        setMaintenanceMutation.mutate({
                          isActive: true,
                          title: maintenanceTitle.trim() || undefined,
                          ...(base64 ? { imageBase64: base64 } : {}),
                        });
                      },
                    )
                  }
                  disabled={setMaintenanceMutation.isPending || maintenanceStatusQuery.data?.isActive}
                  className="rounded-full bg-red-500/85 px-6 py-2.5 text-sm font-black text-white transition hover:bg-red-500 active:scale-[0.97] disabled:opacity-40"
                >
                  {setMaintenanceMutation.isPending ? "جارٍ..." : "تفعيل وضع الصيانة"}
                </button>
                <button
                  onClick={() =>
                    confirmAction(
                      "إنهاء وضع الصيانة",
                      "سيُفتح قسم لمة مجددًا لجميع المستخدمين فورًا. هل أنت متأكد؟",
                      () => setMaintenanceMutation.mutate({ isActive: false }),
                    )
                  }
                  disabled={setMaintenanceMutation.isPending || !maintenanceStatusQuery.data?.isActive}
                  className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-6 py-2.5 text-sm font-black text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.97] disabled:opacity-40"
                >
                  {setMaintenanceMutation.isPending ? "جارٍ..." : "إنهاء الصيانة وفتح القسم"}
                </button>
                {(maintenanceStatusQuery.data?.isActive || maintenanceStatusQuery.data?.imageUrl) && (
                  <button
                    onClick={() =>
                      confirmAction("إزالة صورة الصيانة", "ستُزال صورة إعلان الصيانة المحفوظة. هل أنت متأكد؟", () =>
                        setMaintenanceMutation.mutate({ isActive: maintenanceStatusQuery.data?.isActive ?? false, clearImage: true }),
                      )
                    }
                    disabled={setMaintenanceMutation.isPending}
                    className="rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-black text-white/60 transition hover:bg-white/10 active:scale-[0.97] disabled:opacity-40"
                  >
                    إزالة الصورة المحفوظة
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

                {section === "auditlog" && <AuditLogSection />}
        {/* Confirm dialog for admin destructive actions */}
        <AlertDialog open={!!confirm} onOpenChange={open => !open && setConfirm(null)}>
          <AlertDialogContent dir="rtl" className="border-[#FFD015]/20 bg-[#1a1d5a] text-white">
            <AlertDialogHeader>
              <AlertDialogTitle className="font-black text-white">{confirm?.title}</AlertDialogTitle>
              <AlertDialogDescription className="text-white/70">{confirm?.message}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-row-reverse gap-2">
              <AlertDialogAction
                onClick={() => {
                  confirm?.onConfirm();
                  setConfirm(null);
                }}
                className="bg-[#FFD015] text-[#0f1130] font-black hover:bg-[#e6bc10]"
              >
                تأكيد
              </AlertDialogAction>
              <AlertDialogCancel className="border-white/15 text-white/80 hover:bg-white/10 hover:text-white">
                إلغاء
              </AlertDialogCancel>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </motion.div>
  );
}

function AdminPagination({ page, totalPages, total, onPageChange }: { page: number; totalPages: number; total: number; onPageChange: (p: number) => void }) {
  if (totalPages <= 1) {
    return <p className="mt-3 text-xs text-white/35">إجمالي العناصر: {total}</p>;
  }
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3">
      <p className="text-xs text-white/40">
        الصفحة {page} من {totalPages} • إجمالي {total} عنصر
      </p>
      <div className="flex items-center gap-1.5" dir="rtl">
        <button
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-black text-white/70 transition hover:bg-white/10 disabled:opacity-40"
        >
          السابق
        </button>
        {pages.map(p => (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            className={`min-w-8 rounded-lg border px-2.5 py-1.5 text-xs font-black transition ${
              p === page
                ? "border-[#FFD015]/50 bg-[#FFD015] text-[#0f1130]"
                : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
            }`}
          >
            {p}
          </button>
        ))}
        <button
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-black text-white/70 transition hover:bg-white/10 disabled:opacity-40"
        >
          التالي
        </button>
      </div>
    </div>
  );
}

/**
 * Audit log section: permanent record of dangerous admin actions (per-user delete,
 * bulk ban, bulk unban). Entries are written server-side by the API itself and can
 * never be edited or removed from the admin panel — guaranteeing full accountability.
 */
function AuditLogSection() {
  const [auditPage, setAuditPage] = useState(1);
  const auditQuery = trpc.lamma.admin.adminAuditLog.useQuery({ page: auditPage }, { refetchInterval: 15_000 });
  const entries = auditQuery.data?.entries ?? [];
  const totalPages = Math.max(1, Math.ceil((auditQuery.data?.total ?? 0) / 50));

  const actionMeta: Record<string, { label: string; color: string; icon: typeof History }> = {
    "delete-user": { label: "حذف حساب مستخدم", color: "text-red-300 border-red-400/40 bg-red-500/15", icon: XCircle },
    "bulk-ban": { label: "حظر جماعي", color: "text-amber-300 border-amber-400/40 bg-amber-500/15", icon: Users },
    "bulk-unban": { label: "إلغاء حظر جماعي", color: "text-emerald-300 border-emerald-400/40 bg-emerald-500/15", icon: Users },
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#FFD015]/30 bg-[#0f1130] p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#FFD015]" />
            <h4 className="font-black text-[#FFD015]">سجل العمليات الحساسة</h4>
          </div>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-black text-white/60">
            إجمالي: {auditQuery.data?.total ?? 0}
          </span>
        </div>
        <p className="mb-4 text-xs text-white/50">
          هذا السجل دائم ويُسجَّل تلقائيًا من النظام لكل إجراء إداري حساس: حظر/إلغاء حظر مستخدم، والحظر الجماعي، وإلغاء الحظر الجماعي. وفق سياسة صارمة لا يُحذف أي حساب مستخدم نهائيًا — يُحظر فقط وتبقى كل بياناته وإنجازاته محفوظة، بما في ذلك أثناء تحديثات الموقع.
        </p>

        {auditQuery.isLoading ? (
          <div className="flex items-center justify-center py-10 text-sm text-white/40">جارٍ تحميل السجل...</div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-white/40">
            <History className="w-8 h-8 text-white/20" />
            <span className="text-sm">لا توجد عمليات حساسة مسجلة حتى الآن</span>
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map(entry => {
              const meta = actionMeta[entry.action] ?? { label: entry.action, color: "text-white/70 border-white/15 bg-white/5", icon: History };
              const Icon = meta.icon;
              return (
                <div key={entry.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0a0c24] px-4 py-3">
                  <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black ${meta.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                    {meta.label}
                  </span>
                  <span className="text-xs text-white/70">
                    المنفذ: <strong className="text-white">{entry.actorName ?? "—"}</strong>
                  </span>
                  <span className="flex-1 text-xs text-white/55">{entry.details || "—"}</span>
                  <span className="text-[11px] text-white/40" dir="ltr">
                    {new Date(entry.createdAt).toLocaleString("ar-IQ", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              onClick={() => setAuditPage(1)}
              disabled={auditPage <= 1}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-black text-white/70 transition hover:bg-white/10 disabled:opacity-40"
            >
              الأولى
            </button>
            <button
              onClick={() => setAuditPage(Math.max(1, auditPage - 1))}
              disabled={auditPage <= 1}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-black text-white/70 transition hover:bg-white/10 disabled:opacity-40"
            >
              السابق
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
              <button
                key={p}
                onClick={() => setAuditPage(p)}
                className={`min-w-8 rounded-lg border px-2.5 py-1.5 text-xs font-black transition ${
                  p === auditPage
                    ? "border-[#FFD015]/50 bg-[#FFD015] text-[#0f1130]"
                    : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
                }`}
              >
                {p}
              </button>
            ))}
            <button
              onClick={() => setAuditPage(Math.min(totalPages, auditPage + 1))}
              disabled={auditPage >= totalPages}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-black text-white/70 transition hover:bg-white/10 disabled:opacity-40"
            >
              التالي
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
