/**
 * قالب مشترك للقوالب التجريبية — يستخرج البيانات والمنطق من Home.tsx عبر tRPC مباشرة.
 * الهدف: عرض الصفحة الرئيسية بنفس المحتوى الفعلي من قاعدة البيانات لكن بتصميم مختلف.
 * هذا الملف يستخدمه القوالب التجريبية (TemplateA/B/C) والـ Home الأصلي.
 */
import { trpc } from "@/lib/trpc";

export function useSiteData() {
  const { data: settingsData } = trpc.content.settings.useQuery(undefined, { refetchInterval: 10000 });
  const { data: videosData } = trpc.content.videos.useQuery(undefined, { refetchInterval: 10000 });
  const { data: newsData } = trpc.content.news.useQuery(undefined, { refetchInterval: 10000 });
  const { data: breakingData } = trpc.content.breakingNews.useQuery(undefined, { refetchInterval: 5000 });
  const { data: programsData } = trpc.content.programs.useQuery(undefined);
  const { data: academyData } = trpc.academy.useQuery(undefined);
  const { data: adsQueryData } = trpc.activeAds.useQuery(undefined, { refetchInterval: 60000 });

  // settings returns a Record<key, value> directly from the backend
  const settingsRec = (settingsData as unknown as Record<string, string | null>) || {};
  const getSetting = (key: string): string | null => settingsRec[key] || null;
  const isLive = getSetting("cplus_live_stream") !== null;
  const liveStreamId = getSetting("cplus_live_stream");
  const nextStreamAt = getSetting("cplus_next_stream_at");

  const videos = (videosData as any[]) || [];
  const news = (newsData as any[]) || [];
  const breaking = (breakingData as any[]) || [];
  // content.programs returns { programs: [...], episodesByProgram: Record<id, [...]> }
  const programsRaw = (programsData as any) || { programs: [], episodesByProgram: {} };
  const programs = (programsRaw.programs || []).map((p: any) => ({
    ...p,
    title: p.title,
    episodes: (programsRaw.episodesByProgram?.[String(p.id)] || []).slice().sort((a: any, b: any) => b.sortOrder - a.sortOrder),
  }));
  const courses = (academyData as any[]) || [];
  // activeAds returns a flat array of ads rows with positionKey; group by position
  const adsFlat = (adsQueryData as any[]) || [];
  const ads = {
    top: adsFlat.filter((a: any) => a.positionKey === "top"),
    mid: adsFlat.filter((a: any) => a.positionKey === "mid"),
    bottom: adsFlat.filter((a: any) => a.positionKey === "bottom"),
  };

  return { settings: settingsRec, getSetting, isLive, liveStreamId, nextStreamAt, videos, news, breaking, programs, courses, ads };
}

export const SOCIAL_LINKS = [
  {
    name: "يوتيوب",
    url: "https://www.youtube.com/@cplus_tv",
    icon: "youtube",
    color: "bg-red-600 hover:bg-red-700",
  },
  {
    name: "فيسبوك",
    url: "https://www.facebook.com/cplustv1",
    icon: "facebook",
    color: "bg-blue-600 hover:bg-blue-700",
  },
  {
    name: "تيك توك",
    url: "https://www.tiktok.com/@cplus_tv",
    icon: "tiktok",
    color: "bg-gray-900 hover:bg-black",
  },
  {
    name: "انستغرام",
    url: "https://www.instagram.com/cplus_tv/",
    icon: "instagram",
    color: "bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 hover:opacity-90",
  },
];

export const CONTACT_PHONE = "07770211173";

export const AUTO_NEWS = [
  "تطورات أمنية في المحافظات العراقية",
  "جلسة برلمانية مفتوحة لمناقشة الموازنة العامة",
  "تحديثات أسواق النفط والعقود الآجلة",
  "قمة إقليمية لمناقشة التعاون الاقتصادي",
  "تقرير خاص: تحديات الأمن المائي في المنطقة",
  "مؤتمر صحفي لوزير الخارجية العراقي",
  "تحليل: مستقبل العملية السياسية في العراق",
  "أحدث التطورات العسكرية في المنطقة",
];

export const LOGO_URL = "/media/logo_60536596.webp";

export function extractVideoId(url: string): string {
  const regExp =
    /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? match[2] : url;
}
