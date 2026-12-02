/**
 * CPlus TV - قناة سي بلس الفضائية
 * Broadcast Authority Design
 * Colors: #222590 (blue), #FFD015 (gold), #FFFFFF (white)
 * Features: Live stream (from admin panel), Videos from admin panel, WhatsApp float, Telegram contact form
 */
import { useState, useEffect, useRef, useMemo } from "react";
import type { StreamKind } from "@shared/streamSource";
import { useLocation } from "wouter";
import { Link } from "wouter";
import { useTheme } from "@/contexts/ThemeContext";
import { toYoutubeEmbedUrl } from "@/lib/streamPlaylist";
import { getRecoveryDelayMs } from "@/lib/professionalPlayer";
import { resolveReelEmbed, reelPlatformLabel } from "@shared/reels";
import { formatProgramCountdown, getNextScheduledProgram } from "@/lib/programSchedule";
import { motion, AnimatePresence } from "framer-motion";
import {
  Youtube,
  Facebook,
  Instagram,
  Radio,
  Play,
  Eye,
  Clock,
  Globe,
  Paperclip,
  FileInput,
  Newspaper,
  Info,
  TrendingUp,
  Tv,
  Search,
  Users,
  Music2,
  Sun,
  Moon,
  ArrowUp,
  Activity,
  ExternalLink,
  ChevronLeft,
  Phone,
  Send,
  MessageCircle,
  User,
  Mail,
  X,
  CheckCircle,
  Trash2,
  Pencil,
  EllipsisVertical,
  Share2,

  Maximize,
  Twitter,
  Pin,
  Star,
  Link2,
  Copy,
  Flame,
  Bell,
  BellRing,
  Calendar,
  GraduationCap,
  Smartphone,
  Award,
  Loader2,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  SkipBack,
  SkipForward,
  Repeat,
  Landmark,
} from "lucide-react";
import { usePwa } from "@/hooks/usePwa";
import MobileNavMenu from "@/components/MobileNavMenu";
import ProfessionalLivePlayer from "@/components/ProfessionalLivePlayer";
import { LammaGlobalBell } from "@/components/lamma/LammaGlobalBell";
import { PwaCenter, type PushPreferences } from "@/components/PwaCenter";
import { ReelPlatformBadge } from "@/components/ReelPlatformBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AvatarCircle } from "@/lib/avatar";
import { NewsCard } from "@/components/NewsCard";

// Telegram config
const TELEGRAM_CHAT_ID = "@hassan_clos";

// Social media links
const socialLinks = [
  {
    name: "يوتيوب",
    url: "https://www.youtube.com/@cplus_tv/streams",
    icon: Youtube,
    color: "bg-red-600 hover:bg-red-700",
  },
  {
    name: "فيسبوك",
    url: "https://www.facebook.com/cplustv1",
    icon: Facebook,
    color: "bg-blue-700 hover:bg-blue-800",
  },
  {
    name: "تيك توك",
    url: "https://www.tiktok.com/@cplus_tv",
    icon: Music2,
    color: "bg-gray-900 hover:bg-black",
  },
  {
    name: "انستغرام",
    url: "https://www.instagram.com/cplus_tv/",
    icon: Instagram,
    color: "bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 hover:opacity-90",
  },
];

// Auto news ticker items
const autoNews = [
  "تطورات أمنية في المحافظات العراقية",
  "جلسة برلمانية مفتوحة لمناقشة الموازنة العامة",
  "تحديثات أسواق النفط والعقود الآجلة",
  "قمة إقليمية لمناقشة التعاون الاقتصادي",
  "تقرير خاص: تحديات الأمن المائي في المنطقة",
  "مؤتمر صحفي لوزير الخارجية العراقي",
  "تحليل: مستقبل العملية السياسية في العراق",
  "أحدث التطورات العسكرية في المنطقة",
];

function SafeAdFrame({ code, title }: { code: string; title: string }) {
  return (
    <iframe
      title={`إعلان: ${title || "مساحة إعلانية"}`}
      srcDoc={code}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="strict-origin-when-cross-origin"
      loading="lazy"
      className="h-24 w-full max-w-[728px] rounded-lg border-0 bg-transparent"
    />
  );
}

function DeferredSection({ children, label }: { children: React.ReactNode; label: string }) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || isReady) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: "640px 0px" },
    );

    observer.observe(anchor);
    return () => observer.disconnect();
  }, [isReady]);

  return (
    <div ref={anchorRef} aria-label={label}>
      {isReady ? children : (
        <div className="min-h-[14rem] bg-[#f7f8ff] px-4 py-12" aria-busy="true">
          <div className="container max-w-3xl space-y-4">
            <Skeleton className="mx-auto h-6 w-32 rounded-full" />
            <Skeleton className="mx-auto h-9 w-2/3 max-w-sm" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <span className="sr-only">جارٍ تحميل {label}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Breaking news
const breakingNews = [
  "بث مباشر: قناة سي بلس تغطي أحدث التطورات السياسية والأمنية في العراق والمنطقة",
  "متابعة مستمرة لأهم الأحداث المحلية والدولية على مدار الساعة",
  "تغطيات حصرية وتحليلات معمقة للأوضاع الراهنة",
  "نقل مباشر للجلسات البرلمانية والمؤتمرات الصحفية",
];

// Video categories
const defaultCategories = ["أخبار", "تغطيات", "تقارير", "حوارات", "منوعات"];

// Contact number
const CONTACT_PHONE = "07770211173";

// Types for server-managed content
interface AdminVideo {
  id: string;
  youtubeUrl: string;
  videoId: string;
  title: string;
  description: string;
  category: string;
  createdAt: string;
}

interface AdminNews {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  category: string;
  contentType: "خبر" | "عاجل" | "تحديث" | "تقرير" | "مقابلة";
  isInfographic: boolean;
  createdAt: string;
}

interface AdminLiveStream {
  youtubeUrl: string;
  videoId: string;
  isLive: boolean;
  title: string;
  sourceType?: StreamKind;
}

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

// Helper: format relative time in Arabic
function getRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diff < 60) return "الآن";
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
  if (diff < 604800) return `منذ ${Math.floor(diff / 86400)} يوم`;
  return date.toLocaleDateString("ar-IQ", { month: "short", day: "numeric" });
}

export default function Home() {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [formStatus, setFormStatus] = useState<"idle" | "sending" | "success">("idle");
  const [formData, setFormData] = useState({ name: "", message: "" });
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [liveViewers, setLiveViewers] = useState(850);
  const [liveDuration, setLiveDuration] = useState("00:00:00");

  // Admin-managed content (from localStorage)
  const [adminLiveStream, setAdminLiveStream] = useState<AdminLiveStream | null>(null);
  const [adminVideos, setAdminVideos] = useState<AdminVideo[]>([]);
  const [adminNews, setAdminNews] = useState<AdminNews[]>([]);
  const [infographicOpen, setInfographicOpen] = useState<{ items: AdminNews[]; index: number } | null>(null);
  const [adminBreakingNews, setAdminBreakingNews] = useState<{ id: string; text: string; createdAt: string }[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showMoreVideos, setShowMoreVideos] = useState(false);
  const [adminReels, setAdminReels] = useState<{ id: string; url: string; platform: string; title: string; embedUrl: string | null; mediaId: string | null }[]>([]);
  const [playingReelId, setPlayingReelId] = useState<string | null>(null);
  const [showMoreReels, setShowMoreReels] = useState(false);
  const REELS_PER_PAGE = 8;
  const [showMoreNews, setShowMoreNews] = useState(false);
  const [selectedProgram, setSelectedProgram] = useState<{ id: string; title: string; description: string; imageUrl: string; episodes: { id: string; youtubeUrl: string; youtubeId: string; title: string; description: string; createdAt: string }[]; recommendedEpisodeId?: string | null } | null>(null);
  // عدّاد مشاهدات الحلقات: كل حلقة تُحسب مشاهدة واحدة لكل جلسة (iframe embed لا يسمح بتتبع مباشر)
  const [viewedEpisodes] = useState<Set<string>>(() => new Set());
  const episodeViewMutation = trpc.content.recordView.useMutation();
  const playEpisode = (epId: string) => {
    setPlayingEpisodeId(playingEpisodeId === epId ? null : epId);
    if (playingEpisodeId !== epId && !viewedEpisodes.has(epId)) {
      viewedEpisodes.add(epId);
      const numId = Number(epId);
      if (Number.isFinite(numId) && numId > 0) {
        episodeViewMutation.mutate({ episodeId: numId });
      }
    }
    const el = document.getElementById("program-player");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  // ====== New feature states ======
  const [adminCourses, setAdminCourses] = useState<{ id: string; title: string; description: string; imageUrl: string; lessons: { id: string; youtubeUrl: string; youtubeId: string; title: string; description: string; viewCount: number; createdAt: string }[]; recommendedLessonId?: string | null }[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<{ id: string; title: string; description: string; imageUrl: string; lessons: { id: string; youtubeUrl: string; youtubeId: string; title: string; description: string; viewCount: number; createdAt: string }[]; recommendedLessonId?: string | null } | null>(null);
  const [playingLessonId, setPlayingLessonId] = useState<string | null>(null);
  const [viewedLessons] = useState<Set<string>>(() => new Set());
  const [topVideos, setTopVideos] = useState<{ id: string; youtubeId: string; title: string; views: number }[]>([]);
  const [topNews, setTopNews] = useState<{ id: string; title: string; views: number }[]>([]);
  const [adsData, setAdsData] = useState<{ top: { id: string; title: string; imageUrl: string | null; linkUrl: string | null; adSenseCode: string | null }[]; mid: { id: string; title: string; imageUrl: string | null; linkUrl: string | null; adSenseCode: string | null }[]; bottom: { id: string; title: string; imageUrl: string | null; linkUrl: string | null; adSenseCode: string | null }[] }>({ top: [], mid: [], bottom: [] });
  const [newsTimeFilter, setNewsTimeFilter] = useState<"all" | "day" | "week" | "month">("all");
  const [tipForm, setTipForm] = useState({ authorName: "", contactInfo: "", body: "", fileName: "", fileUrl: "" });
  const [tipFileUploading, setTipFileUploading] = useState(false);
  const [tipSending, setTipSending] = useState(false);
  const [showReminderBar, setShowReminderBar] = useState(false);
  const [streamAvailable, setStreamAvailable] = useState<boolean | null>(null);
  const [isLive, setIsLive] = useState(true);
  // Whether the admin activated the sequential playlist from the control room
  // (the visitor only watches; they cannot toggle the playlist themselves).
  const [playlistPlaying, setPlaylistPlaying] = useState(false);
  const { data: playlistActiveData } = trpc.content.streamPlaylistActive.useQuery(undefined, {
    refetchInterval: 20000,
  });
  const { data: serverPlaylistIndex } = trpc.content.streamPlaylistIndex.useQuery(undefined, {
    refetchInterval: 10000,
  });
  useEffect(() => {
    setPlaylistPlaying(playlistActiveData ?? false);
  }, [playlistActiveData]);
  const persistPlaylistPlaying = (_playing: boolean) => {
    // Admin-controlled playback: no local persistence on the visitor side.
  };
  const [showSignInPanel, setShowSignInPanel] = useState(false);
    const [visitor, setVisitor] = useState<{ memberId: string; name: string } | null>(null);
  const [, navigate] = useLocation();
  // ================================
  const [playingEpisodeId, setPlayingEpisodeId] = useState<string | null>(null);
  const [adminPrograms, setAdminPrograms] = useState<{ id: string; title: string; description: string; imageUrl: string; episodes: { id: string; youtubeUrl: string; youtubeId: string; title: string; description: string; createdAt: string; broadcastDay?: string | null; broadcastTime?: string | null }[]; recommendedEpisodeId?: string | null }[]>([]);
  const [commentAuthor, setCommentAuthor] = useState("");
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const VIDEOS_PER_PAGE = 6;
  const NEWS_PER_PAGE = 6;
  const { theme, toggleTheme } = useTheme();
  const [liveStartTime] = useState(() => new Date());
  const liveContainerRef = useRef<HTMLDivElement>(null);
  const liveIframeRef = useRef<HTMLIFrameElement>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const liveOpenRecordedRef = useRef(false);

  // Share helper functions
  const shareToPlatform = (platform: string, url: string, title: string) => {
    recordSiteEvent.mutate({ eventType: "share_content" });
    const encodedUrl = encodeURIComponent(url);
    const encodedTitle = encodeURIComponent(title);
    let shareUrl = "";

    switch (platform) {
      case "facebook":
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
        break;
      case "twitter":
        shareUrl = `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`;
        break;
      case "whatsapp":
        shareUrl = `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`;
        break;
      case "telegram":
        shareUrl = `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`;
        break;
      default:
        // Copy to clipboard
        navigator.clipboard.writeText(url).then(() => {
          toast.success("تم نسخ الرابط");
        }).catch(() => {
          toast.error("فشل النسخ");
        });
        return;
    }

    window.open(shareUrl, "_blank", "width=600,height=400");
  };

  // Fullscreen helper
  const toggleFullscreen = (containerRef: React.RefObject<HTMLDivElement | null>) => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        console.log("Fullscreen error:", err);
      });
    } else {
      document.exitFullscreen();
    }
  };

  // Listen for fullscreen changes
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Load admin content from shared database (visible to ALL users)
  const { data: settingsData, isLoading: settingsLoading } = trpc.content.settings.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const { data: streamPlaylistData } = trpc.content.streamPlaylist.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const streamPlaylist = streamPlaylistData ?? [];
  const hasStreamPlaylist = streamPlaylist.length > 0;
  // Server-authoritative index: the admin advances it from the control room
  // (visitors only watch the item the admin chose for them).
  const serverPlaylistIndexValue = serverPlaylistIndex ?? 0;
  const clampedPlaylistIndex = Math.max(0, Math.min(serverPlaylistIndexValue, Math.max(0, streamPlaylist.length - 1)));
  const activePlaylistItem = hasStreamPlaylist ? streamPlaylist[clampedPlaylistIndex] ?? streamPlaylist[0] : null;
  const activeLiveTitle = activePlaylistItem?.title || adminLiveStream?.title || "شاهد البث المباشر";
  const activeLiveUrl = activePlaylistItem?.youtubeUrl || adminLiveStream?.youtubeUrl || "https://www.youtube.com/@cplus_tv/streams";
  const activeSourceType: StreamKind = activePlaylistItem?.sourceType || adminLiveStream?.sourceType || "youtube";
  // معرّف يوتيوب فقط؛ المصادر الأخرى (HLS، فيسبوك، mp4، تضمين) تُشغَّل من رابطها مباشرة.
  const activeVideoId = activeSourceType === "youtube" ? (activePlaylistItem?.youtubeId || (adminLiveStream?.isLive ? adminLiveStream.videoId : "")) : "";
  const activeStreamItemId = activePlaylistItem?.id ? Number(activePlaylistItem.id) : undefined;
  const [isStreamReportOpen, setIsStreamReportOpen] = useState(false);
  const [streamReportIssueType, setStreamReportIssueType] = useState<"buffering" | "no_video" | "audio" | "quality" | "offline" | "other">("buffering");
  const [streamReportDetails, setStreamReportDetails] = useState("");
  const [streamReportSubmitted, setStreamReportSubmitted] = useState(false);
  const { data: videosData, isLoading: videosLoading } = trpc.content.videos.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const recordReelClick = trpc.content.recordReelClick.useMutation();
  const { data: reelsData, isLoading: reelsLoading } = trpc.content.reels.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const { data: newsData, isLoading: newsLoading } = trpc.content.news.useQuery(undefined, {
    refetchInterval: 10000,
  });
  const { data: breakingData } = trpc.content.breakingNews.useQuery(undefined, {
    refetchInterval: 5000,
  });
  // Instant breaking-news alert for viewers: when a new item appears (id higher
  // than the last one shown), fire a toast so it pops immediately on screen.
  const lastNotifiedIdRef = useRef<number>(
    Number(localStorage.getItem("cplus_last_breaking_id") || "0"),
  );
  useEffect(() => {
    const items = Array.isArray(breakingData) ? breakingData : [];
    if (items.length === 0) return;
    const newest = items.reduce((a, b) => (a.id > b.id ? a : b));
    if (newest.id > lastNotifiedIdRef.current && newest.headline.trim().length > 0) {
      lastNotifiedIdRef.current = newest.id;
      localStorage.setItem("cplus_last_breaking_id", String(newest.id));
      toast(newest.headline, {
        description: "عاجل — قناة سي بلس الفضائية",
        duration: 10000,
      });
    }
  }, [breakingData]);
  const { data: categoriesData } = trpc.content.categories.useQuery(undefined, {
    refetchInterval: 60000,
  });
  const { data: programsData } = trpc.content.programs.useQuery(undefined, {
    refetchInterval: 10000,
  });
  // Academy courses with their lessons
  const { data: academyData } = trpc.academy.useQuery(undefined, {
    refetchInterval: 15000,
  });
  // Most-watched content
  const { data: topVideosData } = trpc.topContent.videos.useQuery(undefined, {
    refetchInterval: 60000,
  });
  const [weeklyTopNewsState, setWeeklyTopNewsState] = useState<{ id: string; title: string; views: number; imageUrl?: string | null }[]>([]);
  const { data: weeklyTopNewsData } = trpc.topContent.weeklyTopNews.useQuery(undefined, {
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (weeklyTopNewsData) {
      setWeeklyTopNewsState(
        (weeklyTopNewsData as { id: number; title: string; views: number; imageUrl?: string | null }[]).map((n) => ({
          id: String(n.id),
          title: n.title,
          views: Number(n.views ?? 0),
          imageUrl: n.imageUrl ?? null,
        })),
      );
    }
  }, [weeklyTopNewsData]);
  const { data: topNewsData } = trpc.topContent.news.useQuery(undefined, {
    refetchInterval: 60000,
  });
  // Active ad placements
  const { data: adsQueryData } = trpc.activeAds.useQuery(undefined, {
    refetchInterval: 60000,
  });
  const utils = trpc.useUtils();
  const reportStreamIssueMutation = trpc.content.reportStreamIssue.useMutation({
    onSuccess: () => {
      setIsStreamReportOpen(false);
      setStreamReportDetails("");
      setStreamReportSubmitted(true);
      toast.success("تم إرسال بلاغ مشكلة البث إلى فريق القناة");
    },
    onError: (error) => {
      toast.error(error.message || "تعذر إرسال البلاغ، حاول مجددًا");
    },
  });
  const { data: visitorsData } = trpc.content.visitors.count.useQuery(undefined, {
    refetchInterval: 60000,
  });
  const reminderHadRef = useRef<boolean | null>(null);
  const { data: commentsData, isLoading: commentsLoading } = trpc.content.comments.list.useQuery(undefined, {
    refetchInterval: 20000,
  });
  const addCommentMut = trpc.content.comments.add.useMutation({
    onSuccess: () => {
      utils.content.comments.list.invalidate();
      setCommentText("");
      toast.success("تم إرسال تعليقك!");
    },
    onError: () => toast.error("فشل إرسال التعليق، حاول مجددًا"),
  });
  const recordVisitMut = trpc.content.visitors.record.useMutation();
  const recordAdImpressionMut = trpc.content.verifiedAds.recordImpression.useMutation();
  const adImpressionTrackedRef = useRef<Set<number>>(new Set());
  const recordSiteEvent = trpc.analytics.record.useMutation();
  const recordLiveOpenFromInteraction = () => {
    if (liveOpenRecordedRef.current) return;
    liveOpenRecordedRef.current = true;
    recordSiteEvent.mutate({ eventType: "open_live" });
  };

  // Owner-only comment edit/delete (live stream comments)
  const commentUpdateMut = trpc.content.comments.updateMine.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        utils.content.comments.list.invalidate();
        toast.success("تم تحديث التعليق");
      } else toast.error("تعذّر تحديث التعليق");
      setEditCommentId(null);
    },
    onError: (e) => {
      toast.error(e.message);
      setEditCommentId(null);
    },
  });
  const commentDeleteMut = trpc.content.comments.deleteMine.useMutation({
    onSuccess: (res) => {
      if (res.success) {
        utils.content.comments.list.invalidate();
        toast.success("تم حذف التعليق");
      } else toast.error("تعذّر حذف التعليق");
    },
    onError: (e) => toast.error(e.message),
  });
  const [editCommentId, setEditCommentId] = useState<number | null>(null);
  const [editCommentText, setEditCommentText] = useState("");

  function CommentOwnerActions({ commentId, text, memberId }: { commentId: number; text: string; memberId: string }) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="text-white/40 hover:text-[#FFD015] transition-colors" title="إدارة تعليقك">
            <EllipsisVertical className="w-3.5 h-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="text-right">
          <DropdownMenuItem
            onClick={() => {
              setEditCommentText(text);
              setEditCommentId(commentId);
            }}
          >
            <Pencil className="w-4 h-4 ml-2" />
            تعديل
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => {
              if (confirm("هل تريد حذف هذا التعليق نهائيًا؟")) {
                commentDeleteMut.mutate({ id: commentId, memberId });
              }
            }}
          >
            <Trash2 className="w-4 h-4 ml-2" />
            حذف
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  const tipMut = trpc.submitTip.useMutation({
    onSuccess: () => {
      setTipForm({ authorName: "", contactInfo: "", body: "", fileName: "", fileUrl: "" });
      toast.success("تم إرسال مشاركتك بنجاح! شكرًا لمساهمتك في المحتوى الإخباري");
    },
    onError: () => toast.error("فشل إرسال المشاركة، حاول مجددًا"),
  });
  const uploadTipImageMut = trpc.uploadTipImage.useMutation();
  const lessonViewMutation = trpc.recordLessonView.useMutation();
  const newsViewMutation = trpc.topContent.recordNewsView.useMutation();
  const playLesson = (courseId: string, lessonId: string) => {
    setPlayingLessonId(playingLessonId === lessonId ? null : lessonId);
    if (playingLessonId !== lessonId && !viewedLessons.has(lessonId)) {
      viewedLessons.add(lessonId);
      const numId = Number(lessonId);
      if (Number.isFinite(numId) && numId > 0) lessonViewMutation.mutate({ lessonId: numId });
    }
    const el = document.getElementById("academy-player");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  // Notifications are opt-in only. Permission is requested from PwaCenter after an explicit user action.
  useEffect(() => {
    const items = Array.isArray(breakingData) ? breakingData : [];
    if (items.length === 0) return;
    const newest = items.reduce((a, b) => (a.id > b.id ? a : b));
    if (newest.id > lastNotifiedIdRef.current && newest.headline.trim().length > 0) {
      if (Notification.permission === "granted" && document.visibilityState === "hidden") {
        try {
          new Notification("عاجل — قناة سي بلس الفضائية", { body: newest.headline });
        } catch { /* ignore */ }
      }
    }
  }, [breakingData]);
  // Persist local member across reloads
  useEffect(() => {
    const raw = localStorage.getItem("cplus_member");
    if (raw) {
      try {
        setVisitor(JSON.parse(raw));
      } catch { /* ignore */ }
    }
    // Migrate legacy google session to the simple member flow
    const legacy = localStorage.getItem("cplus_google_user");
    if (legacy) localStorage.removeItem("cplus_google_user");
  }, []);
  useEffect(() => {
    if (visitor) localStorage.setItem("cplus_member", JSON.stringify(visitor));
  }, [visitor]);
  // Reminder bar: تظهر بعد 20 ثانية من فتح الصفحة لإعلام الزائر بالإشعارات
  useEffect(() => {
    const t = setTimeout(() => setShowReminderBar(true), 20000);
    return () => clearTimeout(t);
  }, []);
  // Backup stream: check YouTube oEmbed availability every 2 minutes
  useEffect(() => {
    const vid = activeVideoId;
    if (!vid) return;
    const check = () => {
      fetch(`/api/oembed?videoId=${encodeURIComponent(vid)}`)
        .then((r) => r.json())
        .then((j) => {
          const ok = j && j.title != null;
          setStreamAvailable(ok);
          setIsLive(ok);
        })
        .catch(() => {
          setStreamAvailable(false);
          setIsLive(false);
        });
    };
    check();
    const interval = setInterval(check, 120000);
    return () => clearInterval(interval);
  }, [activeVideoId]);
  // ============ Simple local sign-in for notifications & comments ============
  const memberRegisterMut = trpc.memberRegister.useMutation({
    onSuccess: (res) => {
      const member = { memberId: res.memberId, name: res.name };
      setVisitor(member);
      localStorage.setItem("cplus_member", JSON.stringify(member));
    },
    onError: (e) => toast.error(e.message),
  });
  const pushSubMut = trpc.savePushSubscription.useMutation({
    onSuccess: () => toast.success("تم تفعيل الإشعارات — ستتلقى إشعارًا فوريًا عند نشر أي خبر عاجل"),
    onError: () => toast.error("فشل تفعيل الإشعارات"),
  });
  const { canInstall, isInstalled, install } = usePwa();
  const { data: vapidKey } = trpc.vapidPublicKey.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });
  // "ذكّرني بالبث" — remember-me mutations + reminder state query
  const reminderSaveMut = trpc.saveStreamReminder.useMutation({
    onSuccess: () => {
      toast.success("تم تفعيل تذكير البث — نُرسل لك إشعارًا فور انطلاق البث المباشر");
      utils.hasStreamReminder.invalidate().catch(() => {});
    },
    onError: () => toast.error("فشل تفعيل تذكير البث"),
  });
  const reminderDeleteMut = trpc.deleteStreamReminder.useMutation({
    onSuccess: () => {
      toast("تم إلغاء تذكير البث");
      utils.hasStreamReminder.invalidate().catch(() => {});
    },
    onError: () => toast.error("فشل إلغاء التذكير"),
  });
  const toB64 = (buf: ArrayBuffer) => btoa(Array.from(new Uint8Array(buf)).map((b) => String.fromCharCode(b)).join(""));
  /** Subscribe to push (if needed) and opt in to the live-stream reminder. */
  const toggleStreamReminder = async () => {
    if (!vapidKey || !("serviceWorker" in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
      if (!reg) { toast.error("المتصفح لا يدعم إشعارات الدفع"); return; }
      let sub = await reg.pushManager.getSubscription();
      const urlB64ToUint8 = (base64String: string) => {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
        return Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
      };
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapidKey) });
      }
      const k = sub.getKey("p256dh");
      const a = sub.getKey("auth");
      if (!k || !a) { toast.error("فشل إعداد الإشعارات"); return; }
      const payload = { endpoint: sub.endpoint, p256dh: toB64(k), authKey: toB64(a) };
      await pushSubMut.mutateAsync(payload).catch(() => {});
      const had = reminderHadRef.current ?? false;
      if (had) {
        reminderDeleteMut.mutate(payload);
        setReminderState(false);
      } else {
        reminderSaveMut.mutate(payload);
        setReminderState(true);
      }
    } catch {
      toast.error("فشل تفعيل تذكير البث");
    }
  };
  /** Load reminder state lazily once push is actually available. */
  const loadReminderState = async () => {
    if (!vapidKey || !("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (!reg) return;
    const sub = await reg.pushManager.getSubscription().catch(() => null);
    if (!sub) return;
    try {
      reminderHadRef.current = await utils.hasStreamReminder.fetch({ endpoint: sub.endpoint });
    } catch {
      reminderHadRef.current = null;
    }
    setReminderState(reminderHadRef.current);
  };
  const [reminderState, setReminderState] = useState<boolean | null>(null);
  const reminderPending = reminderSaveMut.isPending || reminderDeleteMut.isPending;
  /** Registers the site service worker (if not already) and subscribes to push
   * with the server VAPID public key, then persists the subscription. */
  const subscribeToPush = async (preferences?: PushPreferences) => {
    if (!("serviceWorker" in navigator) || !vapidKey) return false;
    const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (!reg) return false;
    try {
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        const k = existing.getKey("p256dh");
        const a = existing.getKey("auth");
        if (k && a) {
          const toB64 = (buf: ArrayBuffer) => btoa(Array.from(new Uint8Array(buf)).map((b) => String.fromCharCode(b)).join(""));
          await pushSubMut.mutateAsync({ endpoint: existing.endpoint, p256dh: toB64(k), authKey: toB64(a), userAgent: navigator.userAgent.slice(0, 500), ...preferences });
          return true;
        }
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
        const toB64 = (buf: ArrayBuffer) => btoa(Array.from(new Uint8Array(buf)).map((b) => String.fromCharCode(b)).join(""));
        await pushSubMut.mutateAsync({ endpoint: subscription.endpoint, p256dh: toB64(k), authKey: toB64(a), userAgent: navigator.userAgent.slice(0, 500), ...preferences });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };
  // Listen for push relays from the service worker: show an in-page toast
  // (news or new episode) when a push arrives while the tab is focused.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const handler = (event: MessageEvent) => {
      const data = event.data as { type?: string; title?: string; body?: string; kind?: string } | null;
      if (data?.type === "cplus-push") {
        if (data.kind === "episode") {
          toast(`🎬 ${data.title ?? "حلقة جديدة"}`, { description: data.body ?? "" });
        } else if (data.kind === "stream") {
          const nextAt = (data as { nextAt?: string | null }).nextAt;
          toast(`📺 ${data.title ?? "انتهى البث"}`, { description: nextAt ? `شكرًا لمتابعتكم — ${nextAt}` : (data.body ?? "تابعونا على الصفحة الرئيسية"), duration: 10000 });
        } else {
          toast(`📢 ${data.title ?? "خبر عاجل — قناة سي بلس الفضائية"}`, { description: data.body ?? "" });
        }
      }
    };
    navigator.serviceWorker.addEventListener("message", handler);
    return () => navigator.serviceWorker.removeEventListener("message", handler);
  }, []);
  // Open the simple sign-in sheet (register locally with a display name)
  const openSignIn = () => {
    setShowSignInPanel(true);
  };
  const [signInName, setSignInName] = useState("");
  const handleLocalSignIn = async () => {
    if (!signInName.trim()) {
      toast.error("يرجى إدخال اسمك أولاً");
      return;
    }
    memberRegisterMut.mutate({ displayName: signInName.trim() });
  };
  const finishActivateNotifications = async () => {
    setShowSignInPanel(false);
    let perm: NotificationPermission | null =
      typeof Notification !== "undefined" ? Notification.permission : null;
    if (perm === "default") {
      perm = (await Notification.requestPermission().catch(() => null)) as NotificationPermission | null;
    }
    if (perm === "granted") {
      await subscribeToPush();
      toast.success("تم تفعيل الإشعارات — ستتلقى إشعارًا فوريًا عند نشر أي خبر عاجل");
    } else {
      toast.success("تم تسجيل دخولك — فعّل إشعارات المتصفح لتلقي الأخبار العاجلة");
    }
  };
  const signOutVisitor = () => {
    setVisitor(null);
    localStorage.removeItem("cplus_member");
    toast.success("تم تسجيل الخروج");
  };
  // Record a news view when opening a news item from this page (once per session per news)
  const newsViewedRef = useRef(new Set<string>());
  const viewNewsOnce = (id: string) => {
    if (newsViewedRef.current.has(id)) return;
    newsViewedRef.current.add(id);
    newsViewMutation.mutate({ id: Number(id) });
  };
  const videoCategories = (Array.isArray(categoriesData) && categoriesData.length > 0 ? categoriesData : defaultCategories) as string[];

  useEffect(() => {
    if (settingsData) {
      const liveData = settingsData["cplus_live_stream"];
      if (liveData) {
        try {
          setAdminLiveStream(JSON.parse(liveData));
        } catch (e) {
          console.error("Error parsing live stream:", e);
        }
      }
    }
    if (reelsData) {
      setAdminReels(
        reelsData.map((r) => {
          const emb = resolveReelEmbed(r.url, r.platform ?? "");
          return {
            id: String(r.id),
            url: r.url,
            platform: r.platform ?? "youtube",
            title: r.title,
            embedUrl: emb.embedUrl,
            mediaId: emb.mediaId,
          };
        }),
      );
    }
    if (videosData) {
      setAdminVideos(
        videosData.map((v) => ({
          id: String(v.id),
          youtubeUrl: v.youtubeUrl,
          videoId: v.youtubeId,
          title: v.title,
          description: v.description ?? "",
          category: v.category ?? "أخبار",
          createdAt: v.createdAt.toISOString(),
        })),
      );
    }
    if (newsData) {
      setAdminNews(
        newsData.map((n) => ({
          id: String(n.id),
          title: n.title,
          description: n.description ?? "",
          imageUrl: n.imageUrl ?? "",
          category: n.category ?? "أخبار القناة",
          contentType: n.contentType ?? "خبر",
          isInfographic: Boolean(n.isInfographic),
          createdAt: n.createdAt.toISOString(),
        })),
      );
    }
    if (breakingData) {
      setAdminBreakingNews(breakingData.map((b) => ({ id: String(b.id), text: b.headline, createdAt: b.createdAt.toISOString() })));
    }
    if (programsData) {
      setAdminPrograms(
        (programsData.programs ?? []).map((p) => ({
          id: String(p.id),
          title: p.title,
          description: p.description ?? "",
          imageUrl: p.imageUrl ?? "",
          episodes: (programsData.episodesByProgram?.[String(p.id)] ?? []).map((e) => ({
            id: String(e.id),
            youtubeUrl: e.youtubeUrl,
            youtubeId: e.youtubeId,
            title: e.title,
            description: e.description ?? "",
            createdAt: e.createdAt.toISOString(),
          })),
          recommendedEpisodeId: p.recommendedEpisodeId != null ? String(p.recommendedEpisodeId) : null,
        })),
      );
    }
    if (academyData) {
      setAdminCourses(
        (academyData as { id: number; name: string; description: string | null; imageUrl: string | null; recommendedLessonId: number | null; lessons: { id: number; youtubeUrl: string; youtubeId: string; title: string; description: string | null; views: number; createdAt: number }[] }[]).map((c) => ({
          id: String(c.id),
          title: c.name,
          description: c.description ?? "",
          imageUrl: c.imageUrl ?? "",
          lessons: (c.lessons ?? []).map((l) => ({
            id: String(l.id),
            youtubeUrl: l.youtubeUrl,
            youtubeId: l.youtubeId || extractVideoId(l.youtubeUrl) || "",
            title: l.title,
            description: l.description ?? "",
            viewCount: Number(l.views ?? 0),
            createdAt: new Date(l.createdAt).toISOString(),
          })),
          recommendedLessonId: c.recommendedLessonId != null ? String(c.recommendedLessonId) : null,
        })),
      );
    }
    if (topVideosData) {
      setTopVideos(
        topVideosData.map((v: { id: number; youtubeId: string; title: string; views: number }) => ({ id: String(v.id), youtubeId: v.youtubeId ?? "", title: v.title, views: Number(v.views ?? 0) })),
      );
    }
    if (topNewsData) {
      setTopNews(topNewsData.map((n: { id: number; title: string; views: number }) => ({ id: String(n.id), title: n.title, views: Number(n.views ?? 0) })));
    }
    if (adsQueryData) {
      const byKey = (k: string) =>
        (adsQueryData as { id: number; title: string; imageUrl: string | null; linkUrl: string | null; adSenseCode: string | null; positionKey: string }[])
          .filter((a) => a.positionKey === k)
          .map((a) => ({ id: String(a.id), title: a.title, imageUrl: a.imageUrl, linkUrl: a.linkUrl, adSenseCode: a.adSenseCode }));
      setAdsData({ top: byKey("top"), mid: byKey("mid"), bottom: byKey("bottom") });
      // Register one impression per ad per session so admin view counts reflect real exposure.
      adsQueryData.forEach((a: { id: number; adSenseCode?: string | null }) => {
        if (adImpressionTrackedRef.current.has(a.id)) return;
        adImpressionTrackedRef.current.add(a.id);
        recordAdImpressionMut.mutate({ adId: a.id });
      });
    }
  }, [settingsData, videosData, newsData, breakingData, programsData, academyData, topVideosData, topNewsData, adsQueryData, weeklyTopNewsData]);

  // Update time every second
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Scroll detection for back-to-top button
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 500);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Live stream duration update
  useEffect(() => {
    const updateDuration = () => {
      const start = liveStartTime;
      const diff = Date.now() - start.getTime();
      const hours = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setLiveDuration(
        `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
      );
    };
    updateDuration();
    const interval = setInterval(updateDuration, 1000);
    return () => clearInterval(interval);
  }, []);

  // Live viewer count simulation
  useEffect(() => {
    const updateViewers = () => {
      setLiveViewers(prev => {
        const change = Math.floor(Math.random() * 40) - 18;
        return Math.max(400, Math.min(2000, prev + change));
      });
    };
    const interval = setInterval(updateViewers, 5000);
    return () => clearInterval(interval);
  }, []);

  // WhatsApp button show after 3 seconds
  useEffect(() => {
    const waTimer = setTimeout(() => setShowWhatsApp(true), 3000);
    return () => clearTimeout(waTimer);
  }, []);
  // Visitor counter: record once per browser (dedup by persistent visitorId)
  useEffect(() => {
    let visitorId = localStorage.getItem("cplus_visitor_id");
    if (!visitorId) {
      visitorId = `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem("cplus_visitor_id", visitorId);
      recordVisitMut.mutate({ visitorId });
    }
  }, []);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString("ar-IQ", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString("ar-IQ", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  // Send message to Telegram
  const sendToTelegram = async () => {
    if (!formData.name.trim() || !formData.message.trim()) {
      toast.error("يرجى ملء جميع الحقول");
      return;
    }

    setFormStatus("sending");

    try {
      const telegramUrl = `https://t.me/${TELEGRAM_CHAT_ID.replace("@", "")}`;
      const encodedMessage = encodeURIComponent(
        `رسالة من ${formData.name} عبر موقع CPlus TV:\n${formData.message}`
      );
      const directUrl = `${telegramUrl}?text=${encodedMessage}`;
      window.open(directUrl, "_blank");

      setFormStatus("success");
      toast.success("تم فتح تليغرام، أرسل الرسالة مباشرة");
      setFormData({ name: "", message: "" });

      setTimeout(() => setFormStatus("idle"), 3000);
        } catch (error) {
      setFormStatus("idle");
      toast.error("حدث خطأ، يرجى المحاولة مرة أخرى");
    }
  };
  const handleSendComment = () => {
    if (!commentText.trim()) {
      toast.error("يرجى كتابة التعليق");
      return;
    }
    if (!visitor?.memberId) {
      toast.error("التعليق متاح فقط بعد تسجيل الدخول");
      setShowSignInPanel(true);
      return;
    }
    if (sendingComment) return;
    setSendingComment(true);
    addCommentMut.mutate(
      {
        author: commentAuthor.trim().slice(0, 64) || visitor.name || undefined,
        text: commentText.trim().slice(0, 1000),
        memberId: visitor.memberId,
        memberName: visitor.name,
      },
      { onSettled: () => setSendingComment(false) },
    );
  };
  // Live stream embed URL
  const liveFallbackUrl = "https://www.youtube.com/embed/ZpSvlnnvMoo?autoplay=1";
  const liveEmbedUrlDefault = activeSourceType !== "youtube"
    ? activeLiveUrl
    : activeVideoId
      ? toYoutubeEmbedUrl(activeVideoId)
      : liveFallbackUrl;
  // Expected next stream time: read from the channel setting (shown when the stream is off air)
  const nextStreamDisplay = useMemo(() => {
    const raw = settingsData ? settingsData["cplus_next_stream_at"] : null;
    if (!raw) return null;
    const ms = Number(raw);
    if (!Number.isFinite(ms) || ms <= Date.now()) return null;
    const d = new Date(ms);
    return d.toLocaleString("ar-IQ", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }, [settingsData]);
  const nextScheduledProgram = useMemo(
    () => getNextScheduledProgram(
      adminPrograms.flatMap((program) => program.episodes.map((episode) => ({
        id: `${program.id}-${episode.id}`,
        programTitle: program.title,
        episodeTitle: episode.title,
        imageUrl: program.imageUrl,
        broadcastDay: episode.broadcastDay,
        broadcastTime: episode.broadcastTime,
      }))),
      currentTime,
    ),
    [adminPrograms, currentTime],
  );
  const [liveEmbedUrl, setLiveEmbedUrl] = useState(liveEmbedUrlDefault);
  // Error state for the live iframe (e.g. YouTube "Sign in to confirm" blocks embeds).
  // The iframe can't notify us on failure, so we show a retry banner when the user
  // explicitly reports a problem, and after two consecutive reload failures.
  const [liveEmbedError, setLiveEmbedError] = useState(false);
  const [liveLoadFails, setLiveLoadFails] = useState(0);
  useEffect(() => {
    setLiveEmbedError(false);
    setLiveLoadFails(0);
  }, [liveEmbedUrl]);
  const retryLiveEmbed = () => {
    // Force a fresh reload of the same stream URL by cycling state
    const url = liveEmbedUrl;
    setLiveEmbedError(false);
    setLiveEmbedUrl(liveFallbackUrl);
    const next = liveLoadFails + 1;
    setLiveLoadFails(next);
    if (next >= 2) {
      setLiveEmbedError(true);
    } else {
      setTimeout(() => setLiveEmbedUrl(url), 350);
    }
  };
  // Reset to the real stream when adminLiveStream changes (e.g. stream restored)
  useEffect(() => {
    setLiveEmbedUrl(liveEmbedUrlDefault);
  }, [activeLiveUrl, activeSourceType, activePlaylistItem?.id, activePlaylistItem?.youtubeId, adminLiveStream?.isLive, adminLiveStream?.videoId]);
  useEffect(() => {
    // When the admin shrinks the list below the stored index, reset locally so the
    // player keeps showing a valid item until the server refetch arrives.
    if (streamPlaylist.length && (serverPlaylistIndexValue) >= streamPlaylist.length) {
      utils.content.streamPlaylistIndex.invalidate();
    }
  }, [streamPlaylist.length, serverPlaylistIndex, utils]);


  // One-tap playback for the full sequential playlist: ensures the player shows the
  // playlist item (not a fallback) and reloads the iframe with autoplay enabled.
  const startPlaylistPlayback = () => {
    if (!hasStreamPlaylist) {
      toast.error("لا توجد مقاطع في قائمة البث حاليًا");
      return;
    }
    setStreamAvailable(null);
    setFallbackPicked(false);
    const firstItem = streamPlaylist[0];
    const targetUrl = firstItem.youtubeId ? toYoutubeEmbedUrl(firstItem.youtubeId, true) : liveFallbackUrl;
    setLiveEmbedError(false);
    setLiveLoadFails(0);
    setLiveEmbedUrl(targetUrl);
  };
  const stopPlaylistPlayback = () => {
    // Return to the normal live stream view: recompute the default URL.
    setLiveEmbedUrl(liveEmbedUrlDefault);
  };
  const moveIndexMutation = trpc.content.streamPlaylistMoveIndex.useMutation();
  const recordViewMutation = trpc.content.streamPlaylistRecordView.useMutation();
  const goToPlaylistItem = (index: number) => {
    // Jump directly to a playlist item by its index (circular-safe on the server).
    if (!hasStreamPlaylist || moveIndexMutation.isPending) return;
    moveIndexMutation.mutate(
      { step: index - clampedPlaylistIndex },
      {
        onSuccess: result => {
          utils.content.streamPlaylistIndex.invalidate();
          const nextItem = streamPlaylistData?.[result.index] ?? streamPlaylist[0];
          if (nextItem?.youtubeId) {
            setLiveEmbedError(false);
            setLiveLoadFails(0);
            setLiveEmbedUrl(
              (nextItem.sourceType ?? "youtube") === "youtube" ? toYoutubeEmbedUrl(nextItem.youtubeId, true) : nextItem.youtubeUrl,
            );
          }
          // Count this selection as a stream view for the admin leaderboard.
          void recordViewMutation.mutate({ itemId: nextItem?.id ?? 0 });
        },
        onError: () => {
          toast.error("تعذر الانتقال إلى البث المحدد، حاول مجددًا");
        },
      },
    );
  };
  const movePlaylistItem = (step: number) => {
    if (!hasStreamPlaylist || moveIndexMutation.isPending) return;
    moveIndexMutation.mutate(
      { step },
      {
        onSuccess: result => {
          utils.content.streamPlaylistIndex.invalidate();
          const nextItem = streamPlaylistData?.[result.index] ?? streamPlaylist[0];
          if (nextItem?.youtubeId) {
            setLiveEmbedError(false);
            setLiveLoadFails(0);
            setLiveEmbedUrl(
              (nextItem.sourceType ?? "youtube") === "youtube" ? toYoutubeEmbedUrl(nextItem.youtubeId, true) : nextItem.youtubeUrl,
            );
          }
          void recordViewMutation.mutate({ itemId: nextItem?.id ?? 0 });
        },
        onError: () => {
          toast.error("تعذر الانتقال إلى البث الآخر، حاول مجددًا");
        },
      },
    );
  };
  const moveInFlight = moveIndexMutation.isPending;
  // Automatically start the admin-activated playlist (no visitor action needed)
  useEffect(() => {
    if (!playlistPlaying || !hasStreamPlaylist) return;
    startPlaylistPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistPlaying && hasStreamPlaylist]);

  const registerPlaylistEndListener = () => {
    // Ask the embedded YouTube player to report state changes so the site can
    // refresh the server-driven playlist index when an item ends.
    if (!hasStreamPlaylist || !liveIframeRef.current?.contentWindow) return;
    try {
      const command = JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] });
      liveIframeRef.current.contentWindow.postMessage(command, "https://www.youtube.com");
    } catch {
      // If the player API is not available, the 10-second refetch still catches up.
    }
  };
  useEffect(() => {
    if (!hasStreamPlaylist) return;
    const onYouTubeMessage = (event: MessageEvent) => {
      if (event.origin !== "https://www.youtube.com" || event.source !== liveIframeRef.current?.contentWindow) return;
      try {
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (payload?.event === "onStateChange" && Number(payload.info) === 0) {
          // Item ended: automatically advance to the next stream so the visitor
          // gets continuous, hands-free playback (circular list on the server),
          // then refetch so the UI shows the new item and title.
          if (!moveIndexMutation.isPending) {
            moveIndexMutation.mutate({ step: 1 });
          } else {
            utils.content.streamPlaylistIndex.invalidate();
          }
        }
      } catch {
        // Ignore unrelated postMessage traffic from the embedded player.
      }
    };
    window.addEventListener("message", onYouTubeMessage);
    return () => window.removeEventListener("message", onYouTubeMessage);
  }, [hasStreamPlaylist, streamPlaylist.length, utils]);
  // When the user picks "play latest video" while offline we set liveEmbedUrl to that video;
  // the useEffect above resets back to the real stream when it becomes active again.
  const [fallbackPicked, setFallbackPicked] = useState(false);
  useEffect(() => {
    if (!fallbackPicked) return;
    const t = setTimeout(() => setFallbackPicked(false), 60_000);
    return () => clearTimeout(t);
  }, [fallbackPicked]);

  // Loading skeletons while server data is being fetched
  const isLoadingServer = settingsLoading || videosLoading || newsLoading;
  const featuredBreaking = useMemo(() => {
    const item = adminBreakingNews[0];
    if (!item) return null;
    const linkedNews = adminNews.find((news) => news.title.trim() === item.text.trim());
    return { ...item, newsId: linkedNews?.id ?? null };
  }, [adminBreakingNews, adminNews]);

  return (
    <div className="cplus-newsroom min-h-screen bg-background text-foreground font-[Cairo]" dir="rtl">
      <a
        href="#main-content"
        className="sr-only fixed right-4 top-4 z-[100] rounded-xl bg-[#FFD015] px-4 py-3 text-sm font-black text-[#171a61] shadow-xl focus:not-sr-only focus:outline-none focus:ring-2 focus:ring-white"
      >
        تخطَّ إلى المحتوى الرئيسي
      </a>
      {/* Auto News Ticker (Top) */}
      <div className="cplus-newsroom-auto-ticker bg-[#1a1d5a] text-white py-1.5 overflow-hidden" aria-label="آخر أخبار القناة">
        <div className="container flex items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <Newspaper className="w-3.5 h-3.5 text-[#FFD015]" />
            <span className="text-xs font-bold text-[#FFD015]">أخبار</span>
          </div>
          <div className="overflow-hidden flex-1" aria-live="off">
            <div className="animate-marquee flex gap-10 whitespace-nowrap" style={{ "--marquee-duration": "120s" } as React.CSSProperties} aria-hidden="true">
              {autoNews.map((news, i) => (
                <span key={i} className="text-xs text-white/80">
                  {news}
                </span>
              ))}
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-1.5 text-xs">
            <Phone className="w-3 h-3 text-[#FFD015]" />
            <a href={`tel:${CONTACT_PHONE}`} className="text-[#FFD015] font-bold hover:underline">
              {CONTACT_PHONE}
            </a>
          </div>
        </div>
      </div>

      {/* Breaking News Ticker */}
      <div className="cplus-newsroom-breaking-ticker bg-[#0f1130] text-white py-2.5 border-b border-[#FFD015]/20" aria-label="شريط الأخبار العاجلة">
        <div className="container flex items-start gap-3 sm:items-center sm:gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <div className={`w-2.5 h-2.5 rounded-full ${featuredBreaking ? "bg-red-500 animate-live-pulse" : "bg-[#FFD015]"}`} />
            <span className="text-xs font-bold text-[#FFD015]">{featuredBreaking ? "عاجل" : "آخر تحديثات القناة"}</span>
          </div>
          <a
            href={featuredBreaking?.newsId ? `/news/${featuredBreaking.newsId}` : "/news"}
            className="inline-flex min-h-11 min-w-0 flex-1 items-center rounded-md py-1 text-right text-sm font-bold leading-6 text-white hover:text-[#FFD015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD015]"
            aria-label={featuredBreaking ? `قراءة الخبر العاجل: ${featuredBreaking.text}` : "الانتقال إلى آخر الأخبار"}
          >
            <span className="line-clamp-2 break-words sm:line-clamp-1">{featuredBreaking?.text || "تابع آخر أخبار قناة سي بلس وتغطياتها الموثوقة من غرفة الأخبار."}</span>
          </a>
          <div className="mt-2 shrink-0 flex items-center gap-2 pt-1 text-xs sm:mt-0 sm:pt-0">
            <Clock className="w-3.5 h-3.5 text-[#FFD015]" />
            <span className="font-medium text-white/75">{featuredBreaking ? getRelativeTime(featuredBreaking.createdAt) : "محدّث الآن"}</span>
          </div>
        </div>
      </div>

      {/* Top Ad Placement */}
      {(adsData.top.length > 0) && (
        <div className="cplus-newsroom-ad-strip bg-gray-50 border-b border-gray-100">
          <div className="container py-3">
            <div className="flex flex-wrap items-center justify-center gap-3">
              {adsData.top.map((ad) =>
                ad.linkUrl ? (
                  <a
                    key={ad.id}
                    href={ad.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    className="block max-h-24 rounded-lg overflow-hidden"
                  >
                    {ad.imageUrl ? (
                      <img src={ad.imageUrl} alt={ad.title} className="h-24 w-auto object-contain" loading="lazy" />
                    ) : (
                      <span className="inline-block px-6 py-3 bg-[#222590] text-white text-sm font-bold rounded-lg">{ad.title}</span>
                    )}
                  </a>
                ) : ad.adSenseCode ? (
                  <div key={ad.id} className="ad-slot px-4 py-1">
                    <SafeAdFrame code={ad.adSenseCode} title={ad.title} />
                  </div>
                ) : (
                  <div key={ad.id} className="px-6 py-3 bg-gray-200 text-gray-500 text-xs font-medium rounded-lg">
                    {ad.title || "مساحة إعلانية"}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="cplus-newsroom-header bg-gradient-to-l from-[#222590] to-[#1a1d5a] shadow-xl shadow-[#222590]/20">
        <div className="container">
          <div className="flex items-center justify-between py-4">
            {/* Logo Section */}
            <div className="flex items-center gap-4">
              <a href="/" className="flex items-center gap-4">
                <div className="relative">
                  <img
                    src="/media/logo_60536596.webp"
                    alt="CPlus TV"
                    className="h-16 w-16 object-contain"
                  />
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center border-2 border-white">
                    <Radio className="w-3 h-3 text-white" />
                  </div>
                </div>
                <div className="flex flex-col">
                  <h1 className="text-2xl font-black text-white tracking-tight leading-tight">
                    CPlus <span className="text-[#FFD015]">TV</span>
                  </h1>
                  <p className="text-xs text-white/70">قناة سي بلس الفضائية</p>
                </div>
              </a>
            </div>

            <div className="flex items-center gap-2 md:gap-3">
              <a
                href="#live-stream"
                className="hidden md:flex min-h-11 items-center gap-2 rounded-lg border border-[#FFD015]/35 bg-[#FFD015]/10 px-3 py-1.5 text-xs font-bold text-white/90 transition-colors hover:bg-[#FFD015]/20 hover:text-[#FFD015]"
              >
                <Radio className="w-3.5 h-3.5 text-[#FFD015]" />
                البث المباشر
              </a>
              <a
                href="/news"
                className="hidden md:flex min-h-11 items-center gap-2 text-xs text-white/90 hover:text-[#FFD015] transition-colors bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/10 font-bold"
              >
                <Newspaper className="w-3.5 h-3.5" />
                آخر الأخبار
              </a>

              <a
                href="/lamma"
                className="hidden md:flex min-h-11 items-center gap-2 text-xs font-black text-[#FFD015] transition-all duration-200 bg-[#FFD015]/10 hover:bg-[#FFD015]/25 px-3 py-1.5 rounded-lg border border-[#FFD015]/40 shadow-[0_0_18px_#FFD01530] hover:shadow-[0_0_28px_#FFD01555] hover:scale-[1.03]"
              >
                <Users className="w-3.5 h-3.5" />
                لمة
              </a>

              <a
                href="/lamma/projects"
                className="hidden md:flex min-h-11 items-center gap-2 text-xs text-white/90 hover:text-[#3b82f6] transition-colors bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/10 font-bold"
              >
                <Landmark className="w-3.5 h-3.5" />
                المشاريع الموثقة
              </a>

              <a
                href="/programs"
                className="hidden md:flex min-h-11 items-center gap-2 text-xs text-white/90 hover:text-[#FFD015] transition-colors bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/10 font-bold"
              >
                <Tv className="w-3.5 h-3.5" />
                برامج القناة
              </a>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="hidden md:inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/85 transition hover:bg-white/10 hover:text-[#FFD015]" aria-label="فتح روابط إضافية">
                    <EllipsisVertical className="h-4 w-4" />
                    المزيد
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48 text-right" style={{ direction: "rtl" }}>
                  <DropdownMenuItem asChild><a href="/today" className="min-h-11"><Calendar className="ml-2 h-4 w-4" />اليوم على CPlus</a></DropdownMenuItem>
                  <DropdownMenuItem asChild><a href="/academy" className="min-h-11"><GraduationCap className="ml-2 h-4 w-4" />أكاديمية صناع المحتوى</a></DropdownMenuItem>
                                    <DropdownMenuItem asChild><a href="/about" className="min-h-11"><Info className="ml-2 h-4 w-4" />من نحن</a></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><a href="/admin" className="min-h-11 text-muted-foreground"><TrendingUp className="ml-2 h-4 w-4" />لوحة التحكم</a></DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                className="min-w-11 min-h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all duration-300 hover:scale-110 border border-white/10"
                title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#FFD015]" />
                ) : (
                  <Moon className="w-4 h-4 text-[#222590]" />
                )}
              </button>

              <LammaGlobalBell />

              <PwaCenter canInstall={canInstall} isInstalled={isInstalled} install={install} savedCount={0} subscribeToPush={subscribeToPush} />

              <MobileNavMenu />


              {/* Local member account: avatar + name → dropdown to profile / sign-out */}
              {visitor ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="hidden md:flex items-center gap-2 text-xs text-white/90 hover:text-[#FFD015] transition-colors bg-white/5 hover:bg-white/10 pl-2 pr-3 py-1.5 rounded-lg border border-white/10"
                      title={`مسجل: ${visitor.name}`}
                    >
                      <AvatarCircle name={visitor.name} size={24} />
                      <span className="max-w-[120px] truncate font-medium">{visitor.name}</span>
                      <ChevronDown className="w-3 h-3 text-white/40" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="text-right">
                    <DropdownMenuItem onClick={() => navigate("/profile")}>
                      <User className="w-4 h-4 ml-2" />
                      ملفي الشخصي
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={signOutVisitor} className="text-destructive focus:text-destructive">
                      <X className="w-4 h-4 ml-2" />
                      تسجيل الخروج
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}

              {/* Local member account on mobile */}
              {visitor ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="md:hidden w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all duration-300 border border-white/10"
                      title={`مسجل: ${visitor.name}`}
                    >
                      <AvatarCircle name={visitor.name} size={30} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="text-right">
                    <DropdownMenuItem onClick={() => navigate("/profile")}>
                      <User className="w-4 h-4 ml-2" />
                      ملفي الشخصي
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={signOutVisitor} className="text-destructive focus:text-destructive">
                      <X className="w-4 h-4 ml-2" />
                      تسجيل الخروج
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}

              {/* Social Links in Header */}
              <div className="hidden md:flex items-center gap-3">
                {socialLinks.map((social) => (
                  <a
                    key={social.name}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-9 h-9 rounded-full ${social.color} flex items-center justify-center transition-all duration-200 hover:scale-110 hover:shadow-lg shadow-md`}
                    title={social.name}
                  >
                    <social.icon className="w-4 h-4 text-white" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      

      {/* Main Content */}
      <main id="main-content" tabIndex={-1}>
        {/* Live Stream Hero Section */}
        <section id="live-stream" className="relative scroll-mt-5 bg-gradient-to-b from-[#0f1130] to-[#222590] py-8 md:py-10 overflow-hidden">
          <div className="absolute inset-0 opacity-5">
            <div className="absolute top-0 right-0 w-96 h-96 bg-[#FFD015] rounded-full blur-[120px]" />
            <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#222590] rounded-full blur-[120px]" />
          </div>

          <div className="container relative z-10">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-center mb-8"
            >
              {/* Live Stream Indicator */}
              <div className="flex items-center justify-center gap-3 mb-4 flex-wrap">
                <div className="inline-flex items-center gap-2 bg-red-500/10 border border-red-500/30 rounded-full px-5 py-2">
                  <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-live-pulse" />
                  <span className="text-sm font-bold text-red-400">{isLive ? 'بث مباشر الآن' : 'بث مباشر'}</span>
                </div>
                {/* "ذكّرني بالبث" — reminder button shown when the channel is off air */}
                {vapidKey && !isLive && (
                  <motion.button
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    onClick={async () => {
                      if (reminderState === null) {
                        await loadReminderState();
                      }
                      await toggleStreamReminder();
                    }}
                    disabled={reminderPending || !("serviceWorker" in navigator)}
                    className="inline-flex items-center gap-2 bg-[#FFD015]/15 hover:bg-[#FFD015]/25 border border-[#FFD015]/50 rounded-full px-5 py-2 transition-all duration-200 disabled:opacity-50"
                    title={reminderPending ? "جارٍ الحفظ..." : reminderState === false || reminderState === null ? "اشترك لتصلك إشعارًا فور انطلاق البث" : "ألغِ اشتراك التذكير"}
                  >
                    {reminderPending ? (
                      <Loader2 className="w-4 h-4 text-[#FFD015] animate-spin" />
                    ) : reminderState === false || reminderState === null ? (
                      <BellRing className="w-4 h-4 text-[#FFD015]" />
                    ) : (
                      <Bell className="w-4 h-4 text-white/70" />
                    )}
                    <span className={`text-sm font-bold ${reminderState === false || reminderState === null ? "text-[#FFD015]" : "text-white/70"}`}>
                      {reminderPending
                        ? "جارٍ الحفظ..."
                        : reminderState === false || reminderState === null
                          ? "ذكّرني بالبث"
                          : "ألغِ التذكير"}
                    </span>
                  </motion.button>
                )}
              </div>
              <h2 className="text-3xl md:text-4xl font-black text-white mb-2">
                {activeLiveTitle}
              </h2>
              {/* موعد البث القادم المتوقع — يظهر عند توقف البث */}
              {isLive === false && nextStreamDisplay && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 }}
                  className="inline-flex items-center gap-2 bg-[#FFD015]/10 border border-[#FFD015]/40 rounded-full px-5 py-2 mb-2"
                >
                  <Calendar className="w-4 h-4 text-[#FFD015]" />
                  <span className="text-sm font-bold text-[#FFD015]">البث القادم المتوقع: {nextStreamDisplay}</span>
                </motion.div>
              )}
              <p className="text-white/50 text-sm">{formatDate(currentTime)}</p>
            </motion.div>

            {nextScheduledProgram && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.2 }}
                className="mx-auto mb-5 flex max-w-4xl flex-col gap-3 rounded-2xl border border-white/10 bg-[#090b28]/65 p-4 shadow-xl shadow-black/10 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3 text-right">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#FFD015]/30 bg-[#FFD015]/10">
                    <Calendar className="h-5 w-5 text-[#FFD015]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#FFD015]">بعد البث</p>
                    <p className="truncate text-sm font-black text-white">{nextScheduledProgram.program.programTitle}</p>
                    <p className="text-xs text-white/55">
                      {nextScheduledProgram.program.broadcastDay} · {nextScheduledProgram.program.broadcastTime} · {formatProgramCountdown(nextScheduledProgram.minutesUntil)}
                    </p>
                  </div>
                </div>
                <Link
                  href="/programs"
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-bold text-white transition-colors hover:border-[#FFD015]/50 hover:text-[#FFD015]"
                >
                  جدول البرامج
                  <ChevronLeft className="h-4 w-4" />
                </Link>
              </motion.div>
            )}

            {/* YouTube Live Stream Embed */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="max-w-4xl mx-auto"
            >
              <div ref={liveContainerRef} className="relative rounded-2xl overflow-hidden shadow-2xl shadow-black/40 border border-[#FFD015]/20">
                <div className="absolute top-4 right-4 z-20 flex items-center gap-2 bg-black/70 backdrop-blur-md rounded-full px-3 py-1.5">
                  <div className="w-2 h-2 bg-red-500 rounded-full animate-live-pulse" />
                  <span className="text-xs font-bold text-white">
                    {activeLiveTitle}
                  </span>
                </div>

                {/* Fullscreen Button */}
                <button
                  onClick={() => toggleFullscreen(liveContainerRef)}
                  className="absolute top-4 left-4 z-20 min-w-11 min-h-11 rounded-full bg-black/70 backdrop-blur-md flex items-center justify-center hover:bg-[#FFD015] transition-all duration-200 group"
                  title="ملء الشاشة"
                >
                  <Maximize className="w-4 h-4 text-white group-hover:text-[#0f1130]" />
                </button>

                <div className="aspect-video w-full bg-[#000]">
                  {streamAvailable === false ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#0f1130] to-[#1a1d5a] p-6 text-center">
                      <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                        <Tv className="w-8 h-8 text-white/40" />
                      </div>
                      <div>
                        <p className="text-white font-bold text-lg">البث المباشر غير متاح حاليًا</p>
                        <p className="text-white/50 text-sm mt-1 max-w-md">
                          يبدو أن البث على يوتيوب متوقف الآن. تابعنا للحصول على آخر الأخبار أو شاهد أحدث فيديوهات القناة.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap justify-center">
                        <button
                          onClick={() => {
                            const latest = (topVideosData || [])[0];
                            if (latest?.youtubeId) {
                              setLiveEmbedUrl(`https://www.youtube.com/embed/${latest.youtubeId}?autoplay=1`);
                              setFallbackPicked(true);
                              setStreamAvailable(null);
                              toast.success("تم تشغيل أحدث فيديو بدلًا من البث");
                            } else {
                              toast.error("لا توجد فيديوهات متاحة حاليًا");
                            }
                          }}
                          className="inline-flex items-center gap-2 bg-[#FFD015] text-[#0f1130] font-bold px-5 py-2 rounded-lg hover:bg-[#e6bc13] transition-all text-sm hover:scale-105"
                        >
                          <Play className="w-4 h-4" />
                          تشغيل أحدث فيديو
                        </button>
                        <button
                          onClick={() => {
                            setLiveEmbedUrl(liveFallbackUrl);
                            setStreamAvailable(null);
                          }}
                          className="inline-flex items-center gap-2 bg-white/10 border border-white/20 text-white font-bold px-5 py-2 rounded-lg hover:bg-white/20 transition-all text-sm"
                        >
                          <Radio className="w-4 h-4" />
                          إعادة التحقق من البث
                        </button>
                      </div>
                    </div>
                  ) : liveEmbedError ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#0f1130] to-[#1a1d5a] p-6 text-center">
                      <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                        <Tv className="w-8 h-8 text-white/40" />
                      </div>
                      <div>
                        <p className="text-white font-bold text-lg">تعذّر تحميل مشغّل البث</p>
                        <p className="text-white/50 text-sm mt-1 max-w-md">
                          لم يتمكن يوتيوب من تشغيل البث داخل الموقع. يمكنك مشاهدته مباشرة على يوتيوب أو المحاولة مجددًا.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap justify-center">
                        <button
                          onClick={retryLiveEmbed}
                          className="inline-flex items-center gap-2 bg-white/10 border border-white/20 text-white font-bold px-5 py-2 rounded-lg hover:bg-white/20 transition-all text-sm"
                        >
                          <Radio className="w-4 h-4" />
                          المحاولة مجددًا
                        </button>
                        <a
                          href={adminLiveStream?.youtubeUrl || "https://www.youtube.com/@cplus_tv/streams"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 bg-[#FFD015] text-[#0f1130] font-bold px-5 py-2 rounded-lg hover:bg-[#e6bc13] transition-all text-sm"
                        >
                          <Youtube className="w-4 h-4" />
                          شاهد على يوتيوب
                        </a>
                      </div>
                    </div>
                  ) : (
                    <>
                      <ProfessionalLivePlayer
                        containerRef={liveContainerRef}
                        iframeRef={liveIframeRef}
                        embedUrl={liveEmbedUrl}
                        title="CPlus TV - البث المباشر"
                        isFullscreen={isFullscreen}
                        onFullscreenChange={() => setIsFullscreen(Boolean(document.fullscreenElement))}
                        onRetry={retryLiveEmbed}
                        onFocus={recordLiveOpenFromInteraction}
                        onLoad={registerPlaylistEndListener}
                        autoQuality
                        sourceType={activeSourceType}
                      />
                    </>
                  )}
                </div>
              </div>

              {hasStreamPlaylist && activePlaylistItem && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-center">
                  <button
                    onClick={() => movePlaylistItem(-1)}
                    disabled={moveInFlight}
                    className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-bold text-white transition-all hover:bg-white/20 active:scale-[0.97] disabled:opacity-50"
                    title="العودة إلى البث السابق"
                  >
                    <SkipBack className="h-4 w-4 text-[#FFD015]" />
                    البث السابق
                  </button>
                  <span className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white/70">
                    البث {clampedPlaylistIndex + 1} من {streamPlaylist.length}: {activePlaylistItem.title}
                  </span>
                  <button
                    onClick={() => movePlaylistItem(1)}
                    disabled={moveInFlight}
                    className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-xl border border-[#FFD015]/50 bg-[#FFD015]/10 px-4 text-sm font-bold text-[#FFD015] transition-all hover:bg-[#FFD015] hover:text-[#10133e] active:scale-[0.97] disabled:opacity-50"
                    title="الانتقال إلى البث التالي"
                  >
                    البث التالي
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-[11px] text-white/60" title="قائمة البث تتكرر تلقائيًا بعد آخر مقطع">
                    <Repeat className="h-3.5 w-3.5" />
                    تناوب تلقائي
                  </span>
                </div>
              )}
              {hasStreamPlaylist && streamPlaylist.length > 1 && (
                <div className="mx-auto mt-3 max-w-2xl rounded-2xl border border-white/15 bg-white/5 p-3">
                  <p className="mb-2 text-center text-xs font-bold text-white/60">قائمة البث المتتابعة</p>
                  <div className="flex max-h-32 flex-wrap items-center justify-center gap-2 overflow-y-auto py-1.5">
                    {streamPlaylist.map((item, index) => {
                      const isActive = index === clampedPlaylistIndex;
                      const isTopViewed = index === 0;
                      return (
                        <button
                          key={item.id}
                          onClick={() => goToPlaylistItem(index)}
                          disabled={moveInFlight}
                          className={
                            `relative rounded-xl px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.97] disabled:opacity-50 ${
                              isActive
                                ? "border border-[#FFD015] bg-[#FFD015]/20 text-[#FFD015]"
                                : "border border-white/15 bg-white/10 text-white/70 hover:bg-white/20 hover:text-white"
                            }`
                          }
                          title={`${item.title} (${item.views ?? 0} مشاهدة)`}
                        >
                          <span className="opacity-70">{index + 1}.</span> {item.title.length > 28 ? `${item.title.slice(0, 28)}…` : item.title}
                          <span className="ms-1 inline-flex items-center gap-0.5 text-[10px] text-white/50" aria-hidden>
                            <Eye className="h-3 w-3" />
                            {item.views ?? 0}
                          </span>
                          {isTopViewed && (
                            <span
                              className="absolute -top-2 start-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#FFD015] to-[#ffb300] px-1.5 py-0.5 text-[9px] font-extrabold text-[#10133e] shadow-[0_0_8px_rgba(255,208,21,0.6)]"
                              aria-label="الأكثر مشاهدة"
                            >
                              الأكثر مشاهدة
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={async () => {
                    const url = activeLiveUrl;
                    const title = activeLiveTitle || "البث المباشر — قناة سي بلس الفضائية";
                    if (navigator.share) {
                      try {
                        await navigator.share({ title, text: title, url });
                        return;
                      } catch (error) {
                        if ((error as DOMException).name === "AbortError") return;
                      }
                    }
                    shareToPlatform("copy", url, title);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#FFD015]/50 bg-[#FFD015]/10 px-5 text-sm font-black text-[#FFD015] transition hover:bg-[#FFD015] hover:text-[#10133e]"
                >
                  <Share2 className="h-4 w-4" />
                  مشاركة البث
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStreamReportSubmitted(false);
                    setIsStreamReportOpen(true);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-red-300/25 bg-red-500/10 px-5 text-sm font-black text-red-100 transition hover:border-red-200/50 hover:bg-red-500/20 active:scale-[0.98]"
                  aria-label="الإبلاغ عن مشكلة في البث"
                >
                  <AlertTriangle className="h-4 w-4 text-red-300" />
                  الإبلاغ عن مشكلة
                </button>
              </div>
              {streamReportSubmitted && (
                <p className="mt-3 text-center text-xs font-bold text-emerald-200" role="status">
                  شكرًا لك، وصل بلاغك إلى فريق القناة.
                </p>
              )}
              <Dialog open={isStreamReportOpen} onOpenChange={setIsStreamReportOpen}>
                <DialogContent dir="rtl" className="border-white/15 bg-[#10133e] text-white sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl font-black">
                      <AlertTriangle className="h-5 w-5 text-red-300" />
                      الإبلاغ عن مشكلة في البث
                    </DialogTitle>
                    <DialogDescription className="text-right text-white/60">
                      ساعدنا في تحسين التجربة. سيتم إرسال البلاغ إلى لوحة الإدارة لمراجعته.
                    </DialogDescription>
                  </DialogHeader>
                  <form
                    className="space-y-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (reportStreamIssueMutation.isPending) return;
                      reportStreamIssueMutation.mutate({
                        streamItemId: activeStreamItemId,
                        streamTitle: activeLiveTitle,
                        sourceType: activeSourceType,
                        issueType: streamReportIssueType,
                        details: streamReportDetails.trim() || undefined,
                      });
                    }}
                  >
                    <label className="block space-y-2 text-sm font-bold text-white/80">
                      نوع المشكلة
                      <select
                        value={streamReportIssueType}
                        onChange={(event) => setStreamReportIssueType(event.target.value as typeof streamReportIssueType)}
                        className="min-h-11 w-full rounded-xl border border-white/15 bg-[#080a27] px-3 text-sm text-white outline-none focus:border-[#FFD015]/70 focus:ring-2 focus:ring-[#FFD015]/20"
                      >
                        <option value="buffering">تقطّع أو توقف مؤقت</option>
                        <option value="no_video">لا تظهر الصورة</option>
                        <option value="audio">مشكلة في الصوت</option>
                        <option value="quality">مشكلة في الجودة</option>
                        <option value="offline">البث غير متاح</option>
                        <option value="other">مشكلة أخرى</option>
                      </select>
                    </label>
                    <label className="block space-y-2 text-sm font-bold text-white/80">
                      تفاصيل إضافية <span className="font-normal text-white/40">(اختياري)</span>
                      <Textarea
                        value={streamReportDetails}
                        onChange={(event) => setStreamReportDetails(event.target.value.slice(0, 1000))}
                        placeholder="اكتب ما حدث ومتى ظهرت المشكلة…"
                        maxLength={1000}
                        className="min-h-28 resize-y border-white/15 bg-[#080a27] text-white placeholder:text-white/35 focus:border-[#FFD015]/70"
                      />
                      <span className="block text-left text-[11px] font-normal text-white/35">{streamReportDetails.length}/1000</span>
                    </label>
                    <div className="flex justify-start gap-2 pt-1">
                      <Button type="submit" disabled={reportStreamIssueMutation.isPending} className="min-h-11 bg-[#FFD015] font-black text-[#10133e] hover:bg-[#e6bc13]">
                        {reportStreamIssueMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        {reportStreamIssueMutation.isPending ? "جارٍ الإرسال…" : "إرسال البلاغ"}
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setIsStreamReportOpen(false)} className="min-h-11 border-white/15 bg-white/5 text-white hover:bg-white/10">
                        إلغاء
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </motion.div>
            
            {/* قسم تفاعلات المشاهدين أُزيل من الواجهة بناءً على طلب إدارة القناة. */}
            {false && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.35 }}
              className="max-w-4xl mx-auto mt-8"
            >
              <div className="rounded-2xl overflow-hidden shadow-2xl shadow-black/40 border border-[#FFD015]/20 bg-black/40 backdrop-blur-md">
                <div className="flex items-center gap-2 border-b border-white/10 px-5 py-3">
                  <MessageCircle className="w-4 h-4 text-[#FFD015]" />
                  <span className="text-sm font-bold text-white">تفاعلات المشاهدين</span>
                  <span className="text-xs text-white/50">تتحدث تلقائيًا</span>
                </div>
                <div className="h-52 overflow-y-auto px-5 py-3 space-y-3 scrollbar-thin">
                  {commentsLoading && commentsData === undefined ? (
                    <div className="flex items-center justify-center h-full">
                      <span className="text-xs text-white/50">جاري تحميل التعليقات...</span>
                    </div>
                  ) : !(commentsData?.length) ? (
                    <div className="flex items-center justify-center h-full">
                      <span className="text-xs text-white/50">كن أول من يتفاعل مع البث!</span>
                    </div>
                  ) : (
                    (commentsData ?? []).map((c) => (
                      <div
                        key={c.id}
                        className={`rounded-xl px-4 py-2.5 border ${
                          c.pinned === 1
                            ? "bg-[#FFD015]/10 border-[#FFD015]/40"
                            : "bg-white/5 border-white/5"
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          {c.authorPicture ? (
                            <img
                              src={c.authorPicture}
                              alt=""
                              className="w-6 h-6 rounded-full ring-1 ring-[#FFD015]/40"
                              onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                            />
                          ) : (
                            <AvatarCircle name={c.author || "مشاهد"} size={24} />
                          )}
                          {c.googleSub && c.googleSub === visitor?.memberId ? (
                            <CommentOwnerActions
                              commentId={c.id}
                              text={c.text}
                              memberId={visitor.memberId}
                            />
                          ) : null}
                          <span className="text-xs font-bold text-[#FFD015]">{c.author || (c.googleSub ? "مشترك" : "مشاهد")}</span>
                          {c.googleSub ? (
                            <span className="text-[9px] bg-[#222590] text-white/70 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              عضو
                            </span>
                          ) : null}
                          {c.pinned === 1 && (
                            <span className="text-[10px] bg-[#FFD015] text-[#0f1130] px-1.5 py-0.5 rounded-full flex items-center gap-1 font-bold">
                              <Pin className="w-3 h-3" />
                              تعليق مثبّت من القناة
                            </span>
                          )}
                          <span className="text-[10px] text-white/40">{getRelativeTime(c.createdAt.toISOString())}</span>
                        </div>
                        {editCommentId === c.id ? (
                          <div className="flex items-center gap-2 mt-1">
                            <input
                              type="text"
                              value={editCommentText}
                              onChange={(e) => setEditCommentText(e.target.value.slice(0, 1000))}
                              onKeyDown={(e) => e.key === "Enter" && commentUpdateMut.mutate({ id: c.id, memberId: visitor!.memberId, text: editCommentText })}
                              maxLength={1000}
                              autoFocus
                              className="flex-1 bg-white/10 border border-white/20 rounded-lg px-2 py-1 text-xs text-white outline-none"
                            />
                            <button
                              onClick={() => commentUpdateMut.mutate({ id: c.id, memberId: visitor!.memberId, text: editCommentText })}
                              disabled={commentUpdateMut.isPending || !editCommentText.trim()}
                              className="bg-[#FFD015] text-[#0f1130] text-[10px] font-bold px-2.5 py-1 rounded-lg hover:bg-[#e6bc13] transition-all disabled:opacity-50"
                            >
                              {commentUpdateMut.isPending ? "جاري..." : "حفظ"}
                            </button>
                            <button
                              onClick={() => setEditCommentId(null)}
                              className="text-[10px] text-white/60 hover:text-white transition-colors"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-white/85 leading-relaxed">{c.text}</p>
                        )}
                        {c.replyText && (
                          <div className="mt-2 bg-[#222590]/60 border-r-2 border-[#FFD015] rounded-lg px-3 py-1.5">
                            <p className="text-[10px] font-bold text-[#FFD015] mb-0.5">رد القناة:</p>
                            <p className="text-xs text-white/90 leading-relaxed">{c.replyText}</p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
                <div className="border-t border-white/10 px-4 py-3 bg-white/5">
                  {!visitor?.memberId ? (
                    <button
                      onClick={() => setShowSignInPanel(true)}
                      className="w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 border border-white/15 rounded-lg py-2 text-xs font-bold text-white transition-all duration-200"
                    >
                      <User className="w-3.5 h-3.5 text-[#FFD015]" />
                      سجّل دخولك للتعليق
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <AvatarCircle name={visitor?.name || "مشترك"} size={20} />
                      <span className="text-[10px] text-[#FFD015] font-bold truncate">
                        {visitor?.name || "مشترك"}
                      </span>
                      <span className="text-[9px] text-white/30 mr-auto">عضو مسجّل</span>
                      <button
                        onClick={signOutVisitor}
                        className="text-[9px] text-white/40 hover:text-white/80 underline"
                      >
                        خروج
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2 mt-2">
                    <Send className="w-4 h-4 text-white/40" />
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSendComment()}
                      placeholder="اكتب تعليقك..."
                      className="flex-1 bg-transparent text-white text-xs outline-none placeholder:text-white/35"
                      maxLength={1000}
                    />
                    <button
                      onClick={handleSendComment}
                      disabled={sendingComment}
                      className="bg-[#FFD015] text-[#0f1130] text-xs font-bold px-4 py-1.5 rounded-lg hover:bg-[#e6bc13] transition-all duration-200 hover:scale-105 disabled:opacity-50"
                    >
                      {sendingComment ? "جاري..." : "إرسال"}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
            )}
          </div>
        </section>

        {/* Stats Section */}
        <section className="bg-white py-6 border-b border-gray-100 shadow-sm">
          <div className="container">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "بث مباشر", value: "24/7", icon: Radio, color: "text-red-500" },
                { label: "تغطية شاملة", value: "عراقية ودولية", icon: Globe, color: "text-[#222590]" },
                { label: "زوار الموقع", value: `+${(visitorsData?.total ?? 0).toLocaleString("ar-IQ")}`, icon: Eye, color: "text-[#FFD015]" },
                { label: "فيديوهات", value: `${adminVideos.length}+`, icon: Users, color: "text-green-600" },
              ].map((stat, i) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: i * 0.1 }}
                  className="flex items-center gap-3 p-4 rounded-xl bg-gray-50 hover:bg-[#222590]/5 transition-all duration-300 border border-gray-100 hover:border-[#222590]/20"
                >
                  <div className="w-10 h-10 rounded-lg bg-white shadow-sm flex items-center justify-center">
                    <stat.icon className={`w-5 h-5 ${stat.color}`} />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">{stat.label}</p>
                    <p className="font-bold text-sm text-gray-800">{stat.value}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Videos from Admin Panel */}
        <section className="py-14 bg-white">
            <div className="container">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-10 bg-[#222590] rounded-full" />
                  <h2 className="text-xl font-bold text-[#222590]">فيديوهات القناة</h2>
                </div>
                <a
                  href="https://www.youtube.com/@cplus_tv/streams"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#222590] hover:text-[#FFD015] transition-colors flex items-center gap-1"
                >
                  عرض الكل
                  <ChevronLeft className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Currently Playing Video (Inline) */}
              <AnimatePresence mode="wait">
                {playingVideoId && adminVideos.find((v) => v.id === playingVideoId) && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.4 }}
                    className="overflow-hidden mb-8"
                  >
                    <div ref={videoContainerRef} className="rounded-2xl overflow-hidden shadow-2xl border border-[#FFD015]/30 bg-[#0f1130]">
                      <div className="flex items-center justify-between px-5 py-3 bg-[#1a1d5a] border-b border-white/10">
                        <span className="text-sm font-bold text-[#FFD015]">
                          ▶ {adminVideos.find((v) => v.id === playingVideoId)?.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleFullscreen(videoContainerRef)}
                            className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-[#FFD015]/20 transition-colors"
                            title="ملء الشاشة"
                          >
                            <Maximize className="w-4 h-4 text-white/60 hover:text-[#FFD015]" />
                          </button>
                          <button
                            onClick={() => setPlayingVideoId(null)}
                            className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                          >
                            <X className="w-4 h-4 text-white/60" />
                          </button>
                        </div>
                      </div>
                      <div className="aspect-video w-full bg-black">
                        <iframe
                          width="100%"
                          height="100%"
                          src={`https://www.youtube.com/embed/${adminVideos.find((v) => v.id === playingVideoId)?.videoId}?autoplay=1`}
                          title={adminVideos.find((v) => v.id === playingVideoId)?.title}
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="w-full h-full"
                        />
                      </div>
                      {/* Share buttons for playing video */}
                      <div className="flex items-center justify-between px-5 py-3 bg-[#1a1d5a] border-t border-white/10">
                        <span className="text-xs text-white/50 flex items-center gap-1">
                          <Share2 className="w-3.5 h-3.5" /> شارك:
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => shareToPlatform("facebook", adminVideos.find((v) => v.id === playingVideoId)?.youtubeUrl || "", adminVideos.find((v) => v.id === playingVideoId)?.title || "")}
                            className="w-8 h-8 rounded-full bg-[#1877F2] flex items-center justify-center hover:scale-110 transition-transform"
                            title="فيسبوك"
                          >
                            <Facebook className="w-3.5 h-3.5 text-white" />
                          </button>
                          <button
                            onClick={() => shareToPlatform("whatsapp", adminVideos.find((v) => v.id === playingVideoId)?.youtubeUrl || "", adminVideos.find((v) => v.id === playingVideoId)?.title || "")}
                            className="w-8 h-8 rounded-full bg-[#25D366] flex items-center justify-center hover:scale-110 transition-transform"
                            title="واتساب"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-white" />
                          </button>
                          <button
                            onClick={() => shareToPlatform("telegram", adminVideos.find((v) => v.id === playingVideoId)?.youtubeUrl || "", adminVideos.find((v) => v.id === playingVideoId)?.title || "")}
                            className="w-8 h-8 rounded-full bg-[#0088CC] flex items-center justify-center hover:scale-110 transition-transform"
                            title="تليغرام"
                          >
                            <Send className="w-3.5 h-3.5 text-white" />
                          </button>
                          <button
                            onClick={() => shareToPlatform("copy", adminVideos.find((v) => v.id === playingVideoId)?.youtubeUrl || "", adminVideos.find((v) => v.id === playingVideoId)?.title || "")}
                            className="w-8 h-8 rounded-full bg-white/10 border border-white/20 flex items-center justify-center hover:scale-110 transition-transform"
                            title="نسخ الرابط"
                          >
                            <Copy className="w-3.5 h-3.5 text-white" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Search & Filter */}
              <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <div className="relative flex-1">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث عن فيديو بالعنوان أو الوصف..."
                    className="w-full h-11 pr-10 pl-4 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:border-[#222590] focus:ring-2 focus:ring-[#222590]/10 transition-all"
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {["الكل", ...videoCategories].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat === "الكل" ? "" : cat)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 ${
                        (cat === "الكل" && selectedCategory === "") || selectedCategory === cat
                          ? "bg-[#222590] text-white shadow-md"
                          : "bg-gray-100 text-gray-500 hover:bg-[#222590]/10 hover:text-[#222590]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filtered videos */}
              {(() => {
                const filtered = adminVideos.filter((v) => {
                  const matchesSearch = searchQuery === "" || v.title.toLowerCase().includes(searchQuery.toLowerCase()) || v.description.toLowerCase().includes(searchQuery.toLowerCase());
                  const matchesCategory = selectedCategory === "" || v.category === selectedCategory;
                  return matchesSearch && matchesCategory;
                });

                if (filtered.length === 0) {
                  return (
                    <div className="text-center py-12 text-gray-400">
                      <Search className="w-10 h-10 mx-auto mb-3 opacity-50" />
                      <p className="text-sm">لا توجد نتائج مطابقة للبحث</p>
                    </div>
                  );
                }

                return (
                <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {(showMoreVideos ? filtered : filtered.slice(0, VIDEOS_PER_PAGE)).map((video, i) => (
                  <motion.div
                    key={video.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: i * 0.08 }}
                    className={`group bg-gray-50 rounded-xl overflow-hidden border transition-all duration-300 cursor-pointer ${
                      playingVideoId === video.id
                        ? "border-[#FFD015] shadow-lg shadow-[#FFD015]/10 ring-2 ring-[#FFD015]/20"
                        : "border-gray-100 hover:border-[#222590]/30 hover:shadow-lg"
                    }`}
                    onClick={() => setPlayingVideoId(playingVideoId === video.id ? null : video.id)}
                  >
                    <div className="relative aspect-video overflow-hidden">
                      <img
                        src={`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`}
                        alt={video.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          img.src = `https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`;
                        }}
                      />
                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors duration-300 flex items-center justify-center">
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 ${
                          playingVideoId === video.id
                            ? "bg-[#FFD015] scale-100 opacity-100"
                            : "bg-white/90 opacity-0 group-hover:opacity-100 scale-75 group-hover:scale-100"
                        }`}>
                          {playingVideoId === video.id ? (
                            <X className="w-5 h-5 text-[#0f1130] mr-[2px]" />
                          ) : (
                            <Play className="w-5 h-5 text-[#222590] mr-[-2px]" />
                          )}
                        </div>
                      </div>
                      {playingVideoId === video.id && (
                        <div className="absolute top-2 right-2 bg-[#FFD015] text-[#0f1130] text-[10px] font-bold px-2 py-0.5 rounded-full">
                          يُشغَّل الآن
                        </div>
                      )}
                      {/* Share button on video card */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          shareToPlatform("copy", video.youtubeUrl, video.title);
                        }}
                        className="absolute top-2 left-2 w-7 h-7 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-[#FFD015] hover:scale-110"
                        title="نسخ رابط الفيديو"
                      >
                        <Link2 className="w-3.5 h-3.5 text-white" />
                      </button>
                    </div>
                    <div className="p-3.5">
                      <h4 className="font-bold text-sm text-gray-800 line-clamp-2 mb-1.5 group-hover:text-[#222590] transition-colors">
                        {video.title}
                      </h4>
                      {video.description && (
                        <p className="text-xs text-gray-400 line-clamp-2 mb-1.5">
                          {video.description}
                        </p>
                      )}
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <Clock className="w-3 h-3" />
                        <span>{getRelativeTime(video.createdAt)}</span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              {filtered.length > VIDEOS_PER_PAGE && (
                <div className="flex justify-center mt-8">
                  <Button
                    variant="outline"
                    className="border-2 border-[#222590] text-[#222590] hover:bg-[#222590] hover:text-white font-bold px-8 transition-all duration-200"
                    onClick={() => setShowMoreVideos(!showMoreVideos)}
                  >
                    {showMoreVideos ? "عرض أقل" : "عرض المزيد"}
                    <ChevronLeft className={`w-4 h-4 transition-transform duration-300 ${showMoreVideos ? "rotate-90" : ""}`} />
                  </Button>
                </div>
              )}
                            </>              );              })()}
            </div>
          </section>

          {/* قسم الريلزات */}
          {adminReels.length > 0 && (
            <section className="py-12 relative">
              <div className="container">
                <div className="flex items-center gap-4 mb-8">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 via-purple-500 to-indigo-600 flex items-center justify-center">
                      <Music2 className="w-5 h-5 text-white" />
                    </div>
                    <h2 className="text-2xl md:text-3xl font-black text-foreground">الريلزات</h2>
                  </div>
                  <div className="h-1 w-24 bg-gradient-to-r from-[#FFD015] to-transparent rounded-full" />
                </div>

                {playingReelId && (() => {
                  const reel = adminReels.find((r) => r.id === playingReelId);
                  if (!reel || !reel.embedUrl) return null;
                  return (
                    <motion.div
                      className="flex justify-center mb-8"
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 16 }}
                    >
                      <div className="w-full max-w-sm md:max-w-md relative">
                        <iframe
                          src={reel.embedUrl}
                          title={reel.title}
                          className="w-full aspect-[9/16] rounded-xl shadow-2xl"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                        <Button
                          size="icon"
                          onClick={() => setPlayingReelId(null)}
                          className="absolute -top-3 -left-3 w-8 h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-full shadow-lg"
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    </motion.div>
                  );
                })()}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {adminReels.slice(0, showMoreReels ? adminReels.length : REELS_PER_PAGE).map((reel, i) => (
                    <motion.div
                      key={reel.id}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ delay: Math.min(i * 0.06, 0.4), duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                      onClick={() => {
                        setPlayingReelId(reel.id);
                        void recordReelClick.mutateAsync({ id: Number(reel.id) });
                      }}
                      className="cursor-pointer group relative bg-card rounded-xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
                      onMouseMove={(event) => {
                        if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
                        const rect = event.currentTarget.getBoundingClientRect();
                        const px = (event.clientX - rect.left) / rect.width;
                        const py = (event.clientY - rect.top) / rect.height;
                        event.currentTarget.style.transform = `perspective(900px) rotateX(${(py - 0.5) * -12}deg) rotateY(${(px - 0.5) * 12}deg) translateY(-6px)`;
                        event.currentTarget.style.transformStyle = "preserve-3d";
                        event.currentTarget.style.setProperty("--reel-text-z", "translateZ(16px)");
                      }}
                      onMouseLeave={(event) => {
                        event.currentTarget.style.transform = "";
                        event.currentTarget.style.transformStyle = "";
                        event.currentTarget.style.removeProperty("--reel-text-z");
                      }}
                    >
                      {reel.embedUrl ? (
                        <>
                          <iframe
                            src={String(`${reel.embedUrl}${reel.embedUrl.includes("?") ? "&" : "?"}dnt=1`) as never}
                            title={reel.title}
                            className="w-full aspect-[9/16]"
                            loading="lazy"
                            style={{ pointerEvents: "none" }}
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/0 transition-colors duration-300 pointer-events-none">
                            <div className="w-12 h-12 rounded-full bg-[#FFD015] text-[#222590] flex items-center justify-center shadow-lg opacity-90 group-hover:scale-110 transition-transform duration-300">
                              <Play className="w-5 h-5 mr-[-2px]" />
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="w-full aspect-[9/16] bg-muted flex flex-col items-center justify-center p-4 gap-2 text-muted-foreground">
                          <Link2 className="w-6 h-6" />
                          <span className="text-xs text-center">الرابط غير متوفر للتضمين</span>
                        </div>
                      )}
                      <div className="absolute top-2 right-2 bg-black/70 text-white text-[10px] font-bold px-2 py-1 rounded-full backdrop-blur-sm">
                        {reelPlatformLabel(reel.platform)}
                      </div>
                      <ReelPlatformBadge url={reel.url} platform={reel.platform} />
                      {/* النصوص تبرز ثلاثي الأبعاد فوق سطح البطاقة عند التمرير */}
                      <div className="p-3" style={{ transformStyle: "preserve-3d" }}>
                        <p className="text-sm font-bold line-clamp-2 text-foreground transition-transform duration-300" style={{ transform: "var(--reel-text-z, none)" }}>{reel.title}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>

                <div className="flex justify-center mt-8">
                  <Link href="/reels" className="inline-flex items-center gap-2 rounded-xl border-2 border-[#222590] bg-transparent px-8 py-2.5 text-sm font-bold text-[#222590] transition-all duration-200 hover:bg-[#222590] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]">
                    عرض كل الريلزات
                    <ChevronLeft className="w-4 h-4 rotate-180" />
                  </Link>
                </div>
              </div>
            </section>
          )}

          {/* Mid Ad Placement */}
          {adsData.mid.length > 0 && (
            <div className="bg-gray-50/60 border-b border-gray-100 py-4">
              <div className="container flex flex-wrap items-center justify-center gap-3">
                {adsData.mid.map((ad) =>
                  ad.linkUrl ? (
                    <a key={ad.id} href={ad.linkUrl} target="_blank" rel="noopener noreferrer sponsored" className="block max-h-24 rounded-lg overflow-hidden">
                      {ad.imageUrl ? (
                        <img src={ad.imageUrl} alt={ad.title} className="h-24 w-auto object-contain" loading="lazy" />
                      ) : (
                        <span className="inline-block px-6 py-3 bg-[#222590] text-white text-sm font-bold rounded-lg">{ad.title}</span>
                      )}
                    </a>
                  ) : ad.adSenseCode ? (
                    <div key={ad.id} className="ad-slot px-4 py-1">
                      <SafeAdFrame code={ad.adSenseCode} title={ad.title} />
                    </div>
                  ) : (
                    <div key={ad.id} className="px-6 py-3 bg-gray-200 text-gray-500 text-xs font-medium rounded-lg">{ad.title || "مساحة إعلانية"}</div>
                  )
                )}
              </div>
            </div>
          )}

          {/* Most Watched — Tabs (Videos / News / Weekly) */}
          {(topVideos.length > 0 || topNews.length > 0 || weeklyTopNewsState.length > 0) && (
            <MostWatchedSection
              videos={topVideos}
              news={topNews}
              weeklyNews={weeklyTopNewsState}
              newsFilter={newsTimeFilter}
              viewNewsOnce={viewNewsOnce}
            />
          )}

        {/* Programs Section */}
        <section className="py-14 bg-gray-50">
          <div className="container">
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-1.5 h-10 bg-[#222590] rounded-full" />
                <h2 className="text-xl font-bold text-[#222590]">برامج القناة</h2>
              </div>
              {selectedProgram ? (
                <button
                  onClick={() => {
                    setSelectedProgram(null);
                    setPlayingEpisodeId(null);
                  }}
                  className="text-sm font-bold text-[#222590] hover:text-[#FFD015] transition-colors flex items-center gap-1"
                >
                  العودة للبرامج
                  <ChevronLeft className="w-4 h-4 rotate-180" />
                </button>
              ) : (
                <Link
                  to="/programs"
                  className="text-sm font-bold text-[#222590] hover:text-[#FFD015] transition-colors flex items-center gap-1"
                >
                  شاهد الأرشيف الكامل
                  <ChevronLeft className="w-4 h-4 rotate-180" />
                </Link>
              )}
            </div>

            {!selectedProgram ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {adminPrograms.length === 0 ? (
                  <div className="col-span-full text-center py-12 text-gray-400">
                    <Tv className="w-12 h-12 mx-auto mb-3 opacity-40" />
                    <p className="text-sm">لا توجد برامج متاحة حاليًا</p>
                    <p className="text-xs mt-1 opacity-60">تُضاف البرامج وحلقاتها من قبل إدارة القناة</p>
                  </div>
                ) : (
                  adminPrograms.map((program, i) => (
                    <motion.div
                      key={program.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.4, delay: i * 0.1 }}
                      role="button"
                      tabIndex={0}
                      aria-label={`فتح برنامج ${program.title}`}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        recordSiteEvent.mutate({ eventType: "open_program" });
                        setPlayingEpisodeId(program.recommendedEpisodeId || null);
                        setSelectedProgram(program);
                      }}
                      className="group cursor-pointer overflow-hidden rounded-xl border border-gray-100 bg-white transition-all duration-300 hover:border-[#222590]/30 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
                      onMouseMove={(event) => {
                        if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
                        const rect = event.currentTarget.getBoundingClientRect();
                        const px = (event.clientX - rect.left) / rect.width;
                        const py = (event.clientY - rect.top) / rect.height;
                        event.currentTarget.style.transform = `perspective(900px) rotateX(${(py - 0.5) * -12}deg) rotateY(${(px - 0.5) * 12}deg) translateY(-6px)`;
                        event.currentTarget.style.transformStyle = "preserve-3d";
                        event.currentTarget.style.boxShadow = "0 22px 48px -14px rgba(34, 37, 144, 0.4), 0 0 0 1px rgba(34, 37, 144, 0.25)";
                        event.currentTarget.style.setProperty("--prog-text-z", "translateZ(18px)");
                        event.currentTarget.style.setProperty("--prog-text-z-small", "translateZ(10px)");
                      }}
                      onMouseLeave={(event) => {
                        event.currentTarget.style.transform = "";
                        event.currentTarget.style.boxShadow = "";
                        event.currentTarget.style.removeProperty("--prog-text-z");
                        event.currentTarget.style.removeProperty("--prog-text-z-small");
                      }}
                      onClick={() => {
                        recordSiteEvent.mutate({ eventType: "open_program" });
                        // تشغيل الحلقة الموصى بها تلقائيًا إن وُجدت
                        if (program.recommendedEpisodeId) {
                          setPlayingEpisodeId(program.recommendedEpisodeId);
                          const numId = Number(program.recommendedEpisodeId);
                          if (Number.isFinite(numId) && numId > 0 && !viewedEpisodes.has(program.recommendedEpisodeId)) {
                            viewedEpisodes.add(program.recommendedEpisodeId);
                            episodeViewMutation.mutate({ episodeId: numId });
                          }
                        } else {
                          setPlayingEpisodeId(null);
                        }
                        setSelectedProgram(program);
                        const el = document.getElementById("program-player");
                        el?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-[#222590]">
                        {program.imageUrl ? (
                          <div className="absolute inset-0 overflow-visible" style={{ transformStyle: "preserve-3d" }}>
                            <img
                              src={program.imageUrl}
                              alt={program.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              style={{ transformStyle: "preserve-3d", transition: "transform 500ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 200ms ease" }}
                              loading="lazy"
                              decoding="async"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/media/logo_60536596.webp";
                              }}
                            />
                            <span aria-hidden="true" className="cplus-card-shimmer pointer-events-none absolute inset-0 z-10 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </div>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Tv className="w-12 h-12 text-white/40" />
                          </div>
                        )}
                        {program.episodes.length > 0 && (
                          <span className="absolute bottom-2 left-2 bg-black/70 text-white text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1">
                            <Play className="w-3 h-3" />
                            {program.episodes.length} حلقة
                          </span>
                        )}
                      </div>
                      {/* محتوى البطاقة: النصوص تبرز ثلاثي الأبعاد فوق سطح البطاقة عند التمرير */}
                      <div className="p-5" style={{ transformStyle: "preserve-3d" }}>
                        <h3
                          className="font-bold text-[#222590] mb-2 transition-transform duration-300 group-hover:text-[#1a1d5a]"
                          style={{ transform: "var(--prog-text-z, none)" }}
                        >
                          {program.title}
                        </h3>
                        {program.description && (
                          <p className="text-xs text-gray-500 line-clamp-2 mb-3 transition-transform duration-300" style={{ transform: "var(--prog-text-z-small, none)" }}>
                            {program.description}
                          </p>
                        )}
                        <div className="flex items-center justify-between transition-transform duration-300" style={{ transform: "var(--prog-text-z, none)" }}>
                          <span className="text-xs text-gray-400">
                            {program.episodes.length > 0
                              ? `آخر حلقة: ${getRelativeTime(program.episodes[program.episodes.length - 1].createdAt)}`
                              : "لا توجد حلقات بعد"}
                          </span>
                          <span className="text-xs font-bold text-[#222590] flex items-center gap-1">
                            مشاهدة الحلقات
                            <ChevronLeft className="w-3 h-3 rotate-180" />
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="space-y-6">
                {/* Program Header */}
                <div className="flex items-center gap-4 bg-white rounded-xl p-5 border border-gray-100">
                  {selectedProgram.imageUrl && (
                    <img src={selectedProgram.imageUrl} alt={selectedProgram.title} className="w-20 h-14 object-cover rounded-lg" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/media/logo_60536596.webp"; }} />
                  )}
                  <div>
                    <h3 className="text-lg font-bold text-[#222590]">{selectedProgram.title}</h3>
                    {selectedProgram.description && (
                      <p className="text-sm text-gray-500 mt-1">{selectedProgram.description}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">{selectedProgram.episodes.length} حلقة متاحة</p>
                  </div>
                </div>

                {/* Playing episode */}
                {playingEpisodeId && (() => {
                  const ep = selectedProgram.episodes.find((e) => e.id === playingEpisodeId);
                  if (!ep) return null;
                  return (
                    <div className="bg-white rounded-xl overflow-hidden border border-gray-100">
                      <div className="bg-black">
                        <iframe
                          width="100%"
                          height="100%"
                          style={{ aspectRatio: "16/9", width: "100%", minHeight: 240 }}
                          src={`https://www.youtube.com/embed/${ep.youtubeId}?autoplay=1`}
                          title={ep.title}
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                      <div className="p-5">
                        <h4 className="font-bold text-[#222590]">{ep.title}</h4>
                        {ep.description && <p className="text-sm text-gray-500 mt-1">{ep.description}</p>}
                      </div>
                    </div>
                  );
                })()}

                {/* Episodes List */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {selectedProgram.episodes.length === 0 ? (
                    <div className="col-span-full text-center py-12 text-gray-400 text-sm">
                      <Play className="w-8 h-8 mx-auto mb-3 opacity-40" />
                      <p>لا توجد حلقات لهذا البرنامج بعد</p>
                    </div>
                  ) : (
                    selectedProgram.episodes.map((ep, i) => (
                      <motion.div
                        key={ep.id}
                        initial={{ opacity: 0, y: 15 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.3, delay: i * 0.05 }}
                        className={`bg-white rounded-xl overflow-hidden border transition-all duration-300 cursor-pointer hover:shadow-lg ${
                          playingEpisodeId === ep.id ? "border-[#FFD015] ring-2 ring-[#FFD015]/30" : "border-gray-100 hover:border-[#222590]/30"
                        }`}
                        onClick={() => playEpisode(ep.id)}
                      >
                        <div className="relative aspect-video overflow-hidden bg-black group">
                          <img
                            src={`https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`}
                            alt={ep.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              if (e.currentTarget.src.includes("hqdefault")) {
                                e.currentTarget.src = `https://i.ytimg.com/vi/${ep.youtubeId}/mqdefault.jpg`;
                              } else {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/media/logo_60536596.webp";
                              }
                            }}
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/50 transition-colors">
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${playingEpisodeId === ep.id ? "bg-[#FFD015]" : "bg-white/90"}`}>
                              <Play className={`w-5 h-5 ${playingEpisodeId === ep.id ? "text-[#0f1130]" : "text-[#222590]"}`} />
                            </div>
                          </div>
                          {selectedProgram.recommendedEpisodeId === ep.id && (
                            <span className="absolute top-2 right-2 bg-[#FFD015] text-[#0f1130] text-[10px] font-black px-2 py-0.5 rounded flex items-center gap-1 z-10">
                              <Star className="w-3 h-3" /> الموصى بها
                            </span>
                          )}
                          <span className={`absolute top-2 left-2 text-white text-[10px] font-bold px-2 py-0.5 rounded ${selectedProgram.recommendedEpisodeId === ep.id ? "bg-black/70" : "bg-[#222590]"}`}>
                            الحلقة {i + 1}
                          </span>
                        </div>
                        <div className="p-4">
                          <h4 className="text-sm font-bold text-gray-800 line-clamp-1">{ep.title}</h4>
                          <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                            <Clock className="w-3 h-3" />
                            <span>{getRelativeTime(ep.createdAt)}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </div>
        </section>

        {/* Academy Section (Content Creators Academy) */}
        <section className="py-14 bg-white border-t border-gray-100">
          <div className="container">
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-1.5 h-10 bg-[#FFD015] rounded-full" />
                <h2 className="text-xl font-bold text-[#222590] flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#FFD015]" />
                  أكاديمية صناع المحتوى
                </h2>
              </div>
              {selectedCourse ? (
                <button
                  onClick={() => {
                    setSelectedCourse(null);
                    setPlayingLessonId(null);
                  }}
                  className="text-sm font-bold text-[#222590] hover:text-[#FFD015] transition-colors flex items-center gap-1"
                >
                  العودة للدورات
                  <ChevronLeft className="w-4 h-4 rotate-180" />
                </button>
              ) : (
                <Link
                  to="/academy"
                  className="text-sm font-bold text-[#222590] hover:text-[#FFD015] transition-colors flex items-center gap-1"
                >
                  شاهد الأرشيف الكامل
                  <ChevronLeft className="w-4 h-4 rotate-180" />
                </Link>
              )}
            </div>

            {!selectedCourse ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {adminCourses.length === 0 ? (
                  <div className="col-span-full text-center py-12 text-gray-400">
                    <GraduationCap className="w-12 h-12 mx-auto mb-3 opacity-40" />
                    <p className="text-sm">لا توجد دورات متاحة حاليًا</p>
                    <p className="text-xs mt-1 opacity-60">تُضاف الدورات وحلقاتها من قبل إدارة القناة</p>
                  </div>
                ) : (
                  adminCourses.map((course, i) => (
                    <motion.div
                      key={course.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.4, delay: i * 0.1 }}
                      className="group bg-gray-50 rounded-xl overflow-hidden border border-gray-100 hover:border-[#FFD015]/50 hover:shadow-lg transition-all duration-300 cursor-pointer"
                      onClick={() => {
                        if (course.recommendedLessonId) {
                          playLesson(course.id, course.recommendedLessonId);
                        } else {
                          setPlayingLessonId(null);
                        }
                        setSelectedCourse(course);
                      }}
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-[#0f1130]">
                        {course.imageUrl ? (
                          <img
                            src={course.imageUrl}
                            alt={course.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            onError={(e) => { e.currentTarget.style.display = "none"; }}
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <GraduationCap className="w-12 h-12 text-white/40" />
                          </div>
                        )}
                        {course.lessons.length > 0 && (
                          <span className="absolute bottom-2 left-2 bg-black/70 text-white text-[10px] font-bold px-2 py-1 rounded-lg flex items-center gap-1">
                            <Play className="w-3 h-3" />
                            {course.lessons.length} درس
                          </span>
                        )}
                        <span className="absolute top-2 right-2 bg-[#FFD015] text-[#0f1130] text-[10px] font-black px-2 py-1 rounded-full flex items-center gap-1">
                          <Award className="w-3 h-3" />
                          أكاديمية
                        </span>
                      </div>
                      <div className="p-5">
                        <h3 className="font-bold text-[#222590] mb-2 group-hover:text-[#1a1d5a]">{course.title}</h3>
                        {course.description && (
                          <p className="text-xs text-gray-500 line-clamp-2 mb-3">{course.description}</p>
                        )}
                        <span className="text-xs font-bold text-[#222590] flex items-center gap-1">
                          مشاهدة الدروس
                          <ChevronLeft className="w-3 h-3 rotate-180" />
                        </span>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="grid grid-cols-1 lg:grid-cols-3 gap-6"
              >
                <div className="lg:col-span-2" id="academy-player">
                  {playingLessonId && selectedCourse.lessons.find((l) => l.id === playingLessonId) ? (
                    <div className="aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-[#FFD015]/30">
                      <iframe
                        src={`https://www.youtube.com/embed/${selectedCourse.lessons.find((l) => l.id === playingLessonId)?.youtubeId}?autoplay=1&rel=0`}
                        title={selectedCourse.lessons.find((l) => l.id === playingLessonId)?.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full"
                      />
                    </div>
                  ) : (
                    <div className="aspect-video rounded-2xl bg-gradient-to-br from-[#0f1130] to-[#222590] flex flex-col items-center justify-center text-white/70 border border-white/10">
                      <GraduationCap className="w-14 h-14 mb-3 text-[#FFD015]/60" />
                      <p className="text-sm font-medium">اختر درسًا لبدء المشاهدة</p>
                    </div>
                  )}
                </div>
                <div className="bg-gray-50 rounded-2xl border border-gray-100 p-4 max-h-[520px] overflow-y-auto">
                  <h3 className="font-bold text-[#222590] text-sm mb-3">دروس {selectedCourse.title}</h3>
                  <div className="space-y-2">
                    {selectedCourse.lessons.map((lesson, li) => (
                      <button
                        key={lesson.id}
                        onClick={() => playLesson(selectedCourse.id, lesson.id)}
                        className={`w-full flex items-center gap-2.5 p-3 rounded-xl text-right transition-all duration-200 ${playingLessonId === lesson.id ? "bg-[#FFD015] text-[#0f1130] shadow-md" : "bg-white border border-gray-100 hover:border-[#222590]/30 hover:shadow"}`}
                      >
                        <Play className={`w-3.5 h-3.5 shrink-0 ${playingLessonId === lesson.id ? "text-[#0f1130]" : "text-[#222590]/60"}`} />
                        <span className="text-xs font-medium flex-1 truncate">{lesson.title}</span>
                        <span className={`text-[10px] flex items-center gap-0.5 ${playingLessonId === lesson.id ? "text-[#0f1130]/70" : "text-gray-300"}`}>
                          <Eye className="w-3 h-3" />{lesson.viewCount}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </section>

        {/* Infographic Section (important news as large images) */}
        {adminNews.some((n) => n.isInfographic && n.imageUrl) && (
          <section className="py-12 bg-gradient-to-br from-[#222590] to-[#1a1c6e]">
            <div className="container">
              <div className="flex items-center gap-3 mb-8">
                <div className="w-1.5 h-10 bg-[#FFD015] rounded-full" />
                <h2 className="text-xl font-bold text-white">الإنفوجرافيك</h2>
                <span className="text-white/60 text-xs font-medium mr-1">أخبار مهمة بصورة واحدة</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {adminNews
                  .filter((n) => n.isInfographic && n.imageUrl)
                  .map((n, i) => (
                    <motion.div
                      key={n.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.35, delay: i * 0.06 }}
                      onClick={() => setInfographicOpen({ items: adminNews.filter((x) => x.isInfographic && x.imageUrl), index: i })}
                      className="group relative aspect-[3/4] rounded-2xl overflow-hidden cursor-pointer shadow-xl"
                    >
                      <img
                        src={n.imageUrl}
                        alt={n.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <div className="absolute bottom-0 inset-x-0 p-3">
                        <h3 className="text-white font-bold text-sm line-clamp-2">{n.title}</h3>
                      </div>
                      <div className="absolute top-3 right-3 bg-[#FFD015] text-[#0f1130] text-[10px] font-black px-2.5 py-1 rounded-full shadow">
                        إنفوجرافيك
                      </div>
                    </motion.div>
                  ))}
              </div>
            </div>
          </section>
        )}

        {/* Infographic Lightbox Modal */}
        {infographicOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center"
            onClick={() => setInfographicOpen(null)}
          >
            <button
              onClick={() => setInfographicOpen(null)}
              className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
            {infographicOpen.items.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setInfographicOpen({
                    ...infographicOpen,
                    index: (infographicOpen.index + 1) % infographicOpen.items.length,
                  });
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors z-10"
                aria-label="التالي"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
            {infographicOpen.items.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setInfographicOpen({
                    ...infographicOpen,
                    index:
                      (infographicOpen.index - 1 + infographicOpen.items.length) % infographicOpen.items.length,
                  });
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors z-10"
                aria-label="السابق"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}
            <div
              className="max-h-[90vh] max-w-[92vw] flex flex-col items-center gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={infographicOpen.items[infographicOpen.index].imageUrl}
                alt={infographicOpen.items[infographicOpen.index].title}
                className="max-h-[78vh] w-auto rounded-2xl shadow-2xl"
              />
              <h3 className="text-white font-bold text-base text-center max-w-xl">
                {infographicOpen.items[infographicOpen.index].title}
              </h3>
            </div>
          </div>
        )}

        {/* Photo News Gallery Section (news with images only) */}
        <section className="py-14 bg-white">
            <div className="container">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-10 bg-[#FFD015] rounded-full" />
                  <h2 className="text-xl font-bold text-[#222590]">الأخبار المصورة</h2>
                  <span className="text-gray-400 text-xs font-medium mr-1">أخبار مدعّمة بصور</span>
                </div>
              </div>
              {(() => {
                const photoNews = adminNews.filter((n) => n.imageUrl);
                if (photoNews.length === 0) {
                  return (
                    <div className="text-center text-gray-400 text-sm py-8">
                      لا توجد أخبار مصورة بعد
                    </div>
                  );
                }
                return (
                  <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 [&>*]:mb-4">
                    {photoNews.map((n, i) => (
                      <motion.div
                        key={n.id}
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.35, delay: (i % 6) * 0.05 }}
                        onClick={() => { viewNewsOnce(n.id); window.open(`/news/${n.id}`, "_self"); }}
                        className="group relative rounded-2xl overflow-hidden break-inside-avoid cursor-pointer shadow-md hover:shadow-xl transition-all duration-300"
                      >
                        <div className="relative aspect-[16/10]">
                          <img
                            src={n.imageUrl}
                            alt={n.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                          <h3 className="absolute bottom-0 inset-x-0 p-4 text-white font-bold text-sm line-clamp-2">
                            {n.title}
                          </h3>
                        </div>
                        <div className="bg-gray-50 px-4 py-3">
                          <p className="text-xs text-gray-400 line-clamp-2">{n.description}</p>
                          <span className="text-[10px] text-gray-300 block mt-1">
                            {new Date(n.createdAt).toLocaleDateString("ar-IQ", { month: "long", day: "numeric" })}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </section>

        {/* News Section */}
        <section className="py-14 bg-white">
            <div className="container">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-10 bg-[#222590] rounded-full" />
                  <h2 className="text-xl font-bold text-[#222590]">آخر الأخبار</h2>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mb-6">
                {(["all", "day", "week", "month"] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setNewsTimeFilter(k)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-200 ${newsTimeFilter === k ? "bg-[#222590] text-white shadow-md" : "bg-white border border-gray-200 text-gray-500 hover:border-[#222590]/40 hover:text-[#222590]"}`}
                  >
                    {k === "all" ? "الكل" : k === "day" ? "اليوم" : k === "week" ? "الأسبوع" : "الشهر"}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {(() => {
                  const now = Date.now();
                  const filtered = adminNews.filter((n) => {
                    if (newsTimeFilter === "all") return true;
                    const diff = now - new Date(n.createdAt).getTime();
                    if (newsTimeFilter === "day") return diff <= 86400000;
                    if (newsTimeFilter === "week") return diff <= 604800000;
                    return diff <= 2592000000;
                  });
                  return (showMoreNews ? filtered : filtered.slice(0, NEWS_PER_PAGE)).map((newsItem, i) => (
                    <motion.div
                    key={newsItem.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: i * 0.1 }}
                    className="h-full"
                  >
                    <NewsCard item={newsItem} onOpen={() => viewNewsOnce(newsItem.id)} priority={i < 2} />
                    </motion.div>
                  ));
                })()}
              </div>

              {adminNews.length > NEWS_PER_PAGE && (
                <div className="flex justify-center mt-8">
                  <Button
                    variant="outline"
                    className="border-2 border-[#222590] text-[#222590] hover:bg-[#222590] hover:text-white font-bold px-8 transition-all duration-200"
                    onClick={() => setShowMoreNews(!showMoreNews)}
                  >
                    {showMoreNews ? "عرض أقل" : "عرض المزيد"}
                    <ChevronLeft className={`w-4 h-4 transition-transform duration-300 ${showMoreNews ? "rotate-90" : ""}`} />
                  </Button>
                </div>
              )}
            </div>
          </section>

        <DeferredSection label="أقسام التواصل والمشاركة">
        {/* Social Media Section */}
        <section className="py-14 bg-gray-50/80">
          <div className="container">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-center mb-10"
            >
              <div className="inline-flex items-center gap-2 bg-[#222590]/5 rounded-full px-4 py-1.5 mb-3">
                <Globe className="w-3.5 h-3.5 text-[#222590]" />
                <span className="text-xs font-semibold text-[#222590]">تواصل معنا</span>
              </div>
              <h2 className="text-2xl md:text-3xl font-black text-[#222590] mb-3">
                تابعنا على منصات التواصل
              </h2>
              <p className="text-gray-500 text-sm max-w-md mx-auto">
                انضم إلى مجتمعنا وتابع أحدث الأخبار والبث المباشر
              </p>
            </motion.div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-5 max-w-2xl mx-auto">
              {socialLinks.map((social, i) => (
                <motion.a
                  key={social.name}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.1 }}
                  className="group flex flex-col items-center gap-3 p-6 rounded-2xl bg-white shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1.5 border border-gray-100"
                >
                  <div
                    className={`w-14 h-14 rounded-2xl ${social.color} flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:rotate-3 transition-all duration-300`}
                  >
                    <social.icon className="w-6 h-6 text-white" />
                  </div>
                  <span className="font-bold text-sm text-gray-700 group-hover:text-[#222590] transition-colors">
                    {social.name}
                  </span>
                </motion.a>
              ))}
            </div>
          </div>
        </section>

        {/* Contact Form Section */}
        <section className="py-14 bg-white">
          <div className="container">
            <div className="max-w-2xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5 }}
                className="text-center mb-10"
              >
                <div className="inline-flex items-center gap-2 bg-[#222590]/5 rounded-full px-4 py-1.5 mb-3">
                  <MessageCircle className="w-3.5 h-3.5 text-[#222590]" />
                  <span className="text-xs font-semibold text-[#222590]">تواصل معنا</span>
                </div>
                <h2 className="text-2xl md:text-3xl font-black text-[#222590] mb-3">
                  أرسل لنا رسالة
                </h2>
                <p className="text-gray-500 text-sm max-w-md mx-auto">
                  لديك خبر أو اقتراح؟ تواصل معنا مباشرة وسيتم إرسال رسالتك عبر تليغرام
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="bg-gray-50 rounded-2xl p-6 md:p-8 border border-gray-100 shadow-sm"
              >
                <AnimatePresence mode="wait">
                  {formStatus === "success" ? (
                    <motion.div
                      key="success"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="text-center py-8"
                    >
                      <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                        <CheckCircle className="w-8 h-8 text-green-600" />
                      </div>
                      <h3 className="text-lg font-bold text-gray-800 mb-2">
                        تم إرسال رسالتك بنجاح
                      </h3>
                      <p className="text-sm text-gray-500">
                        سيتم الرد عليك في أقرب وقت ممكن
                      </p>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="form"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-5"
                    >
                      <div className="relative">
                        <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                          type="text"
                          placeholder="الاسم الكامل"
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="pr-10 h-12 bg-white border-gray-200 focus:border-[#222590] focus:ring-[#222590]/20 rounded-xl"
                        />
                      </div>

                      <div className="relative">
                        <Mail className="absolute right-3 top-3.5 w-4 h-4 text-gray-400" />
                        <Textarea
                          placeholder="اكتب رسالتك أو خبرك هنا..."
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          className="pr-10 min-h-[120px] bg-white border-gray-200 focus:border-[#222590] focus:ring-[#222590]/20 rounded-xl resize-none"
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <p className="text-xs text-gray-400 flex items-center gap-1">
                          <Send className="w-3 h-3" />
                          سيتم إرسال الرسالة عبر تليغرام
                        </p>
                        <Button
                          onClick={sendToTelegram}
                          disabled={formStatus === "sending"}
                          className="bg-[#222590] hover:bg-[#1a1d5a] text-white font-bold px-8 h-11 rounded-xl shadow-lg shadow-[#222590]/20 transition-all duration-200 hover:scale-105 disabled:opacity-50"
                        >
                          {formStatus === "sending" ? (
                            <span className="flex items-center gap-2">
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              جاري الإرسال...
                            </span>
                          ) : (
                            <span className="flex items-center gap-2">
                              <Send className="w-4 h-4" />
                              إرسال الرسالة
                            </span>
                          )}
                        </Button>
                      </div>

                      <div className="flex items-center justify-center gap-2 pt-2">
                        <a
                          href="https://t.me/hassan_clos"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#222590]/60 hover:text-[#222590] transition-colors flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" />
                          تواصل مباشرة عبر تليغرام
                        </a>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Submit a News Tip Section */}
        <section className="py-14 bg-gradient-to-b from-[#0f1130] to-[#1a1d5a] text-white">
          <div className="container">
            <div className="max-w-2xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5 }}
                className="text-center mb-8"
              >
                <div className="inline-flex items-center gap-2 bg-[#FFD015]/10 rounded-full px-4 py-1.5 mb-3 border border-[#FFD015]/30">
                  <Flame className="w-3.5 h-3.5 text-[#FFD015]" />
                  <span className="text-xs font-semibold text-[#FFD015]">شاركنا خبرًا أو شاهدًا</span>
                </div>
                <h2 className="text-2xl md:text-3xl font-black mb-3">
                  شاهدت حدثًا مهمًا؟
                </h2>
                <p className="text-white/60 text-sm max-w-md mx-auto">
                  أرسل لنا الخبر أو المقطع وسنتواصل معك مباشرة عبر تيليجرام
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="bg-white/5 backdrop-blur rounded-2xl p-6 md:p-8 border border-white/10"
              >
                <div className="space-y-5">
                  <div className="relative">
                    <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="text"
                      placeholder="الاسم (اختياري)"
                      value={tipForm.authorName}
                      onChange={(e) => setTipForm({ ...tipForm, authorName: e.target.value })}
                      className="pr-10 h-12 bg-white/10 border-white/15 text-white placeholder:text-white/40 focus:border-[#FFD015]/60 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                    <Input
                      type="text"
                      placeholder="وسيلة تواصل معك (رقم/تيليجرام)"
                      value={tipForm.contactInfo}
                      onChange={(e) => setTipForm({ ...tipForm, contactInfo: e.target.value })}
                      className="pr-10 h-12 bg-white/10 border-white/15 text-white placeholder:text-white/40 focus:border-[#FFD015]/60 focus:ring-[#FFD015]/20 rounded-xl"
                    />
                  </div>
                  <div className="relative">
                    <MessageCircle className="absolute right-3 top-3.5 w-4 h-4 text-white/40" />
                    <Textarea
                      placeholder="اكتب تفاصيل الخبر أو الموقع والأحداث التي شاهدتها..."
                      value={tipForm.body}
                      onChange={(e) => setTipForm({ ...tipForm, body: e.target.value })}
                      className="pr-10 min-h-[120px] bg-white/10 border-white/15 text-white placeholder:text-white/40 focus:border-[#FFD015]/60 focus:ring-[#FFD015]/20 rounded-xl resize-none"
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-xs text-white/60 font-medium flex items-center gap-2">
                      <Paperclip className="w-3.5 h-3.5" />
                      إرفاق صورة أو ملف (اختياري — حد أقصى 8 ميغابايت)
                    </label>
                    <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 border border-white/15 hover:border-[#FFD015]/50 transition-colors w-fit">
                      <FileInput className="w-4 h-4 text-[#FFD015]" />
                      <span className="text-xs text-white/80">
                        {tipFileUploading ? "جاري الرفع..." : tipForm.fileName ? tipForm.fileName : "اختر ملفًا"}
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf,.mp4"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 8 * 1024 * 1024) {
                            toast.error("حجم الملف يتجاوز 8 ميغابايت");
                            e.target.value = "";
                            return;
                          }
                          setTipFileUploading(true);
                          try {
                            const base64 = await new Promise<string>((resolve, reject) => {
                              const reader = new FileReader();
                              reader.onload = () => resolve(String(reader.result));
                              reader.onerror = reject;
                              reader.readAsDataURL(file);
                            });
                            const res = await uploadTipImageMut.mutateAsync({ base64, mimeType: file.type, fileName: file.name });
                            setTipForm((f) => ({ ...f, fileName: file.name, fileUrl: res.url }));
                            toast.success("تم رفع المرفق");
                          } catch {
                            toast.error("تعذر رفع الملف، يمكنك الإرسال بدونه");
                          } finally {
                            setTipFileUploading(false);
                            e.target.value = "";
                          }
                        }}
                      />
                    </label>
                    {tipForm.fileName && (
                      <button
                        type="button"
                        onClick={() => setTipForm((f) => ({ ...f, fileName: "", fileUrl: "" }))}
                        className="text-[10px] text-white/50 hover:text-[#FFD015] transition-colors w-fit"
                      >
                        إزالة المرفق ({tipForm.fileName})
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    <a
                      href="https://t.me/cplu_s"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-white/50 hover:text-[#FFD015] transition-colors flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      قناة تيليجرام
                    </a>
                    <Button
                      onClick={() => {
                        if (!tipForm.body.trim()) {
                          toast.error("يرجى كتابة تفاصيل الخبر أولًا");
                          return;
                        }
                        tipMut.mutate({
                          authorName: tipForm.authorName.trim() || undefined,
                          contactInfo: tipForm.contactInfo.trim() || undefined,
                          body: tipForm.body.trim(),
                          fileName: tipForm.fileName || undefined,
                          fileUrl: tipForm.fileUrl || undefined,
                        });
                      }}
                      disabled={tipSending || tipMut.isPending}
                      className="bg-[#FFD015] hover:bg-[#e6bb12] text-[#0f1130] font-black px-8 h-11 rounded-xl shadow-lg shadow-[#FFD015]/20 transition-all duration-200 hover:scale-105 disabled:opacity-50"
                    >
                      {tipMut.isPending ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          جاري الإرسال...
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <Send className="w-4 h-4" />
                          إرسال المشاركة
                        </span>
                      )}
                    </Button>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>
        </DeferredSection>

        {/* Bottom Ad */}
        {adsData.bottom.length > 0 && (
          <section className="py-4 bg-[#0a0b20]/50">
            <div className="container">
              <div className="flex flex-wrap items-center justify-center gap-4">
                {adsData.bottom.map((ad) =>
                  ad.adSenseCode ? (
                    <div key={ad.id} className="ad-slot px-4 py-1">
                      <SafeAdFrame code={ad.adSenseCode} title={ad.title} />
                    </div>
                  ) : ad.imageUrl ? (
                    <a
                      key={ad.id}
                      href={ad.linkUrl || "#"}
                      target={ad.linkUrl ? "_blank" : undefined}
                      rel={ad.linkUrl ? "noopener noreferrer" : undefined}
                      className="block max-w-full"
                      title={ad.title}
                    >
                      <img
                        src={ad.imageUrl}
                        alt={ad.title}
                        className="max-w-full max-h-40 rounded-xl border border-white/10 hover:border-[#FFD015]/40 transition-colors"
                      />
                    </a>
                  ) : null,
                )}
              </div>
            </div>
          </section>
        )}

        {/* Breaking News Strip */}
        <section className="py-5 bg-gradient-to-l from-[#222590] via-[#1a1d5a] to-[#0f1130] relative overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-0 right-0 w-64 h-64 bg-[#FFD015] rounded-full blur-[80px]" />
          </div>
          <div className="container relative z-10">
            <div className="flex items-center gap-4">
              <div className="shrink-0 flex items-center gap-2">
                <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-live-pulse" />
                <span className="text-sm font-bold text-[#FFD015]">آخر الأخبار</span>
              </div>
              <div className="h-5 w-px bg-white/20" />
              <div className="overflow-hidden flex-1">
                <p className="text-white/90 text-sm font-medium truncate">
                  قناة سي بلس الفضائية تنقل لكم أحدث التطورات والأحداث بشكل مباشر ومستمر
                </p>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <Eye className="w-4 h-4 text-white/50" />
                <span className="text-xs text-white/50">متابعة حية</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Follow Reminder Bar */}
      {/* Simple local sign-in dialog (register with a display name) for notifications and live comments */}
      <Dialog open={showSignInPanel} onOpenChange={setShowSignInPanel}>
        <DialogContent
          dir="rtl"
          className="w-[calc(100%-2rem)] max-w-md rounded-2xl border-0 bg-white p-8 shadow-2xl dark:bg-[#1a1d3a]"
        >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-[#222590]/10 flex items-center justify-center">
                  <BellRing className="w-6 h-6 text-[#222590]" />
                </div>
                <DialogHeader className="gap-0 text-right">
                  <DialogTitle className="text-lg font-bold text-gray-900 dark:text-white">إشعارات الأخبار العاجلة</DialogTitle>
                  <DialogDescription className="text-sm text-gray-500 dark:text-white/60">وصلك كل خبر عاجل فور نشره</DialogDescription>
                </DialogHeader>
              </div>
              <p className="text-sm text-gray-600 dark:text-white/70 leading-relaxed mb-6">
                سجّل دخولك سريعًا بكتابة اسمك لتفعيل الإشعارات الفورية والتعليق على البث المباشر، وبمجرد إضافة أي خبر عاجل من لوحة التحكم ستظهر لك رسالة فورية حتى لو كنت تتصفح تبويبًا آخر.
              </p>
              <div className="flex flex-col gap-3">
                <input
                  type="text"
                  value={signInName}
                  onChange={(e) => setSignInName(e.target.value)}
                  placeholder="اكتب اسمك هنا"
                  maxLength={64}
                  dir="rtl"
                  className="w-full h-12 rounded-xl border border-gray-300 dark:border-white/20 bg-white dark:bg-white/5 px-4 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#222590] transition-all"
                  onKeyDown={(e) => { if (e.key === "Enter") handleLocalSignIn(); }}
                />
                <button
                  onClick={handleLocalSignIn}
                  disabled={memberRegisterMut.isPending}
                  className="w-full h-12 rounded-xl bg-[#222590] hover:bg-[#1b1e75] transition-all flex items-center justify-center gap-2 font-bold text-white shadow-md disabled:opacity-60"
                >
                  {memberRegisterMut.isPending ? (
                    <><span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />جارٍ التسجيل...</>
                  ) : (
                    <>سجّل دخولك</>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-gray-400 dark:text-white/40 text-center mt-4">
                بعد تسجيل دخولك سيتم طلب إذن الإشعارات لتفعيلها تلقائيًا
              </p>
        </DialogContent>
      </Dialog>

      <AnimatePresence>
        {showReminderBar && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.3 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] bg-[#0f1130] border border-[#FFD015]/40 rounded-2xl shadow-2xl px-5 py-3 flex items-center gap-4 max-w-md w-[calc(100%-2rem)]"
          >
            <BellRing className="w-5 h-5 text-[#FFD015] shrink-0" />
            <div className="flex-1">
              <p className="text-white text-xs font-bold mb-1">لا تفوّت جديدنا!</p>
              <p className="text-white/60 text-[11px] leading-relaxed">اشترك في قناتنا وتابعنا على المنصات ليصلك كل جديد</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a href="https://www.youtube.com/@cplus_tv?sub_confirmation=1" target="_blank" rel="noopener noreferrer" className="w-7 h-7 rounded-lg bg-red-600 flex items-center justify-center hover:scale-110 transition-transform" title="يوتيوب">
                <Youtube className="w-3.5 h-3.5 text-white" />
              </a>
              <a href="https://www.instagram.com/cplus_tv/" target="_blank" rel="noopener noreferrer" className="w-7 h-7 rounded-lg bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 flex items-center justify-center hover:scale-110 transition-transform" title="إنستغرام">
                <Instagram className="w-3.5 h-3.5 text-white" />
              </a>
              <a href="https://www.facebook.com/cplustv1" target="_blank" rel="noopener noreferrer" className="w-7 h-7 rounded-lg bg-blue-700 flex items-center justify-center hover:scale-110 transition-transform" title="فيسبوك">
                <Facebook className="w-3.5 h-3.5 text-white" />
              </a>
            </div>
            <button onClick={() => setShowReminderBar(false)} className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors shrink-0" title="إخفاء">
              <X className="w-3.5 h-3.5 text-white/60" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="bg-[#0a0b20] text-white border-t border-white/5">
        <div className="container py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <div className="flex items-center gap-3 mb-5">
                <img
                  src="/media/logo_60536596.webp"
                  alt="CPlus TV"
                  className="h-14 w-14 object-contain"
                />
                <div>
                  <h3 className="text-xl font-black">
                    CPlus <span className="text-[#FFD015]">TV</span>
                  </h3>
                  <p className="text-xs text-white/40">قناة سي بلس الفضائية</p>
                </div>
              </div>
              <p className="text-sm text-white/50 leading-relaxed">
                قناة سي بلس الفضائية - نقف مع الأحداث لننقل لكم الحقيقة كما هي. تغطية شاملة
                ومستمرة على مدار الساعة.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-sm mb-5 text-[#FFD015]">روابط سريعة</h4>
              <ul className="space-y-2.5">
                <li>
                  <a href="/" className="text-sm text-white/50 hover:text-white transition-colors flex items-center gap-2">
                    <div className="w-1 h-1 bg-[#FFD015] rounded-full" />
                    الرئيسية
                  </a>
                </li>
                <li>
                  <a href="/live" className="text-sm text-white/50 hover:text-white transition-colors flex items-center gap-2">
                    <div className="w-1 h-1 bg-[#FFD015] rounded-full" />
                    البث المباشر
                  </a>
                </li>
                <li>
                  <a href="/about" className="text-sm text-white/50 hover:text-white transition-colors flex items-center gap-2">
                    <div className="w-1 h-1 bg-[#FFD015] rounded-full" />
                    من نحن
                  </a>
                </li>
                                <li>
                  <a href="/admin" className="text-sm text-white/50 hover:text-white transition-colors flex items-center gap-2">
                    <div className="w-1 h-1 bg-[#FFD015] rounded-full" />
                    لوحة التحكم
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-sm mb-5 text-[#FFD015]">تواصل معنا</h4>
              <div className="flex items-center gap-3 mb-4">
                {socialLinks.map((social) => (
                  <a
                    key={social.name}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-10 h-10 rounded-xl ${social.color} flex items-center justify-center transition-all duration-200 hover:scale-110 hover:shadow-lg shadow-md`}
                    title={social.name}
                  >
                    <social.icon className="w-4 h-4 text-white" />
                  </a>
                ))}
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/5">
                <p className="text-xs text-white/40 leading-relaxed mb-2">
                  تابع البث المباشر على يوتيوب وتابعنا على جميع منصات التواصل الاجتماعي للحصول على آخر الأخبار
                </p>
                <a href={`tel:${CONTACT_PHONE}`} className="flex items-center gap-2 text-[#FFD015] text-sm font-bold hover:underline mb-2">
                  <Phone className="w-4 h-4" />
                  {CONTACT_PHONE}
                </a>
                <a
                  href="https://t.me/hassan_clos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-[#222590] text-sm font-bold hover:text-[#FFD015] transition-colors"
                >
                  <Send className="w-4 h-4" />
                  تليغرام
                </a>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-3">
            <p className="text-xs text-white/30">
              © {new Date().getFullYear()} قناة سي بلس الفضائية CPlus TV. جميع الحقوق محفوظة.
            </p>
            <p className="text-xs text-white/30">
              البث المباشر متاح على مدار الساعة عبر يوتيوب
            </p>
          </div>
        </div>
      </footer>

      {/* Back to Top Button */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0, y: 20 }}
            transition={{ duration: 0.3, type: "spring", bounce: 0.4 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-6 right-6 z-50 w-12 h-12 rounded-full bg-[#222590] hover:bg-[#1a1d5a] text-white shadow-lg shadow-[#222590]/30 flex items-center justify-center transition-all duration-200 hover:scale-110 hover:shadow-xl hover:shadow-[#222590]/40 border border-white/10"
            title="العودة للأعلى"
          >
            <ArrowUp className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* WhatsApp Floating Button */}
      <AnimatePresence>
        {showWhatsApp && (
          <motion.a
            href={`https://wa.me/9647770211173`}
            target="_blank"
            rel="noopener noreferrer"
            initial={{ opacity: 0, scale: 0, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0, y: 20 }}
            transition={{ duration: 0.4, type: "spring", bounce: 0.5 }}
            className="fixed bottom-6 left-6 z-50 group"
            title="تواصل عبر واتساب"
          >
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-green-500 animate-ping opacity-20" />
              <div className="relative w-14 h-14 rounded-full bg-green-500 shadow-lg shadow-green-500/30 flex items-center justify-center hover:scale-110 transition-transform duration-200 hover:shadow-xl hover:shadow-green-500/40">
                <MessageCircle className="w-6 h-6 text-white" />
              </div>
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                <div className="bg-white text-gray-700 text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                  تواصل عبر واتساب
                </div>
              </div>
            </div>
          </motion.a>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Most Watched section with three tabs: Videos / News / Weekly Top (extracted for readability). */
function MostWatchedSection({
  videos,
  news,
  weeklyNews,
  viewNewsOnce,
}: {
  videos: { id: string; youtubeId: string; title: string; views: number }[];
  news: { id: string; title: string; views: number; imageUrl?: string | null }[];
  weeklyNews: { id: string; title: string; views: number; imageUrl?: string | null }[];
  newsFilter: "all" | "day" | "week" | "month";
  viewNewsOnce: (id: string) => void;
}) {
  const [tab, setTab] = useState<"videos" | "news" | "weekly">("videos");
  const anyVideos = videos.length > 0;
  const anyNews = news.length > 0;
  const anyWeekly = weeklyNews.length > 0;
  useEffect(() => {
    if (tab === "videos" && !anyVideos && anyNews) setTab("news");
    if (tab === "videos" && !anyVideos && !anyNews && anyWeekly) setTab("weekly");
    if (tab === "news" && !anyNews && !anyWeekly && anyVideos) setTab("videos");
    if (tab === "weekly" && !anyWeekly && anyNews) setTab("news");
    if (tab === "weekly" && !anyWeekly && !anyNews && anyVideos) setTab("videos");
  }, [tab, anyVideos, anyNews, anyWeekly]);
  return (
    <div className="bg-white border-b border-gray-100 py-8">
      <div className="container">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-red-500" />
            <h3 className="text-lg font-bold text-[#222590]">الأكثر مشاهدة</h3>
          </div>
          <div className="flex items-center gap-2">
            {(anyVideos || anyNews || anyWeekly) && (
            <div role="tablist" aria-label="تصنيف الأكثر مشاهدة" className="flex items-center bg-gray-100 rounded-lg p-0.5">
              <button
                onClick={() => setTab("videos")}
                role="tab"
                aria-selected={tab === "videos"}
                className={`px-4 py-1.5 text-xs font-bold rounded-md transition-colors ${tab === "videos" ? "bg-[#222590] text-white" : "text-gray-500 hover:text-[#222590]"}`}
              >
                فيديوهات
              </button>
              <button
                onClick={() => setTab("news")}
                role="tab"
                aria-selected={tab === "news"}
                className={`px-4 py-1.5 text-xs font-bold rounded-md transition-colors ${tab === "news" ? "bg-[#222590] text-white" : "text-gray-500 hover:text-[#222590]"}`}
              >
                أخبار
              </button>
              <button
                onClick={() => setTab("weekly")}
                role="tab"
                aria-selected={tab === "weekly"}
                className={`px-4 py-1.5 text-xs font-bold rounded-md transition-colors ${tab === "weekly" ? "bg-[#FFD015] text-[#0f1130]" : "text-gray-500 hover:text-[#222590]"}`}
              >
                هذا الأسبوع
              </button>
            </div>
            )}
            <Link
              to="/most-read"
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#222590]/20 px-3 text-xs font-bold text-[#222590] transition hover:border-[#FFD015] hover:bg-[#FFD015]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222590]"
            >
              كل الأكثر قراءة
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden">
          {(tab === "weekly" ? weeklyNews : tab === "videos" ? videos : news).map((item: { id: string; title: string; views: number; youtubeId?: string; imageUrl?: string | null }, i: number) =>
            "youtubeId" in item && item.youtubeId ? (
              <a
                key={item.id}
                href={`https://www.youtube.com/watch?v=${item.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 w-52 group"
              >
                <div className="relative aspect-video rounded-lg overflow-hidden bg-[#0f1130] mb-2">
                  <img
                    src={`https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <span className="absolute bottom-1 left-1 bg-black/80 text-white text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1">
                    <Eye className="w-3 h-3" />{item.views}
                  </span>
                </div>
                <p className="text-xs font-medium text-gray-600 line-clamp-2 group-hover:text-[#222590] transition-colors">
                  {i + 1}. {item.title}
                </p>
              </a>
            ) : (
              <button
                key={item.id}
                onClick={() => {
                  viewNewsOnce(item.id);
                  window.location.href = `/news/${item.id}`;
                }}
                className="shrink-0 w-52 text-right group"
              >
                <div className="relative aspect-video rounded-lg overflow-hidden bg-[#0f1130] mb-2">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Newspaper className="w-8 h-8 text-[#FFD015]/70" />
                    </div>
                  )}
                  <span className="absolute bottom-1 left-1 bg-black/80 text-white text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1">
                    <Eye className="w-3 h-3" />{item.views}
                  </span>
                </div>
                <p className="text-xs font-medium text-gray-600 line-clamp-2 group-hover:text-[#222590] transition-colors">
                  {i + 1}. {item.title}
                </p>
              </button>
            ),
          )}
          {!anyVideos && tab === "videos" && (
            <p className="text-xs text-gray-400 py-6">لا توجد فيديوهات مشاهدة بكثرة بعد</p>
          )}
          {!anyNews && tab === "news" && (
            <p className="text-xs text-gray-400 py-6">لا توجد أخبار مشاهدة بكثرة بعد</p>
          )}
          {!anyWeekly && tab === "weekly" && (
            <p className="text-xs text-gray-400 py-6">لا توجد أخبار رائجة هذا الأسبوع بعد</p>
          )}
        </div>
      </div>
    </div>
  );
}
