/**
 * منطق لَمّة الاجتماعي المشترك بين الخادم والواجهة.
 * دوال خالصة (pure) بلا اعتماديات حتى تُختبر بسهولة وتُستخدم في الطرفين.
 */

export const LAMMA_COMMUNITY_CATEGORIES = [
  "tech",
  "photo",
  "sports",
  "news",
  "design",
  "games",
  "culture",
  "business",
  "other",
] as const;

export type LammaCommunityCategory = (typeof LAMMA_COMMUNITY_CATEGORIES)[number];

export const LAMMA_COMMUNITY_CATEGORY_LABELS: Record<LammaCommunityCategory, string> = {
  tech: "التقنية",
  photo: "التصوير",
  sports: "الرياضة",
  news: "الأخبار",
  design: "التصميم",
  games: "الألعاب",
  culture: "الثقافة",
  business: "الأعمال",
  other: "أخرى",
};

const HASHTAG_REGEX = /#([a-zA-Z0-9_؀-ۿ]{2,30})/g;

/** يوحّد شكل الوسم: بلا #، بلا تطويل، وبأحرف لاتينية صغيرة. */
export function normalizeHashtag(raw: string): string {
  return raw.replace(/^#+/, "").replace(/ـ/g, "").trim().toLowerCase();
}

/** يستخرج الوسوم الفريدة من نص منشور. */
export function extractHashtags(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  for (const match of Array.from(text.matchAll(HASHTAG_REGEX))) {
    const tag = normalizeHashtag(match[1]);
    if (tag.length >= 2) found.add(tag);
  }
  return Array.from(found);
}

export interface TrendingTag {
  tag: string;
  posts: number;
  engagement: number;
}

/** يحسب الوسوم الرائجة من مجموعة منشورات حديثة. كل منشور يُحسب مرة واحدة لكل وسم. */
export function computeTrendingTags(
  posts: { text: string | null; likesCount: number; commentsCount: number }[],
  limit = 10,
): TrendingTag[] {
  const byTag = new Map<string, TrendingTag>();
  for (const post of posts) {
    for (const tag of extractHashtags(post.text)) {
      const entry = byTag.get(tag) ?? { tag, posts: 0, engagement: 0 };
      entry.posts += 1;
      entry.engagement += post.likesCount + post.commentsCount * 2;
      byTag.set(tag, entry);
    }
  }
  return Array.from(byTag.values())
    .sort((a, b) => b.posts - a.posts || b.engagement - a.engagement || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}

export interface FeedSignals {
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  createdAt: Date | string | number;
  /** هل يتابع المشاهد صاحب المنشور؟ */
  authorFollowed: boolean;
  /** هل المنشور في مجتمع انضم إليه المشاهد؟ */
  inJoinedCommunity: boolean;
  /** هل يطابق المنشور أحد اهتمامات المشاهد؟ */
  matchesInterest: boolean;
}

export type FeedReason = "following" | "community" | "interest" | "trending" | "recent";

/**
 * درجة ترتيب «لك»: تفاعل موزون مع تناقص زمني (نصف العمر ~18 ساعة)
 * ومضاعِفات للمتابَعين والمجتمعات والاهتمامات.
 */
export function scoreFeedPost(signals: FeedSignals, now: number = Date.now()): number {
  const created = new Date(signals.createdAt).getTime();
  const ageHours = Math.max(0, (now - created) / 3_600_000);
  const engagement = 1 + signals.likesCount * 2 + signals.commentsCount * 3 + signals.repostsCount * 4;
  const decay = Math.pow(0.5, ageHours / 18);
  let boost = 1;
  if (signals.authorFollowed) boost += 1.5;
  if (signals.inJoinedCommunity) boost += 1;
  if (signals.matchesInterest) boost += 0.75;
  return Math.log2(1 + engagement) * decay * boost;
}

/** سبب ظهور المنشور للمستخدم — يُعرض له ليفهم التوصية ويتحكم بها. */
export function feedReason(signals: FeedSignals): FeedReason {
  if (signals.authorFollowed) return "following";
  if (signals.inJoinedCommunity) return "community";
  if (signals.matchesInterest) return "interest";
  if (signals.likesCount + signals.commentsCount + signals.repostsCount >= 5) return "trending";
  return "recent";
}

export const FEED_REASON_LABELS: Record<FeedReason, string> = {
  following: "من حساب تتابعه",
  community: "من مجتمع انضممت إليه",
  interest: "يطابق اهتماماتك",
  trending: "رائج الآن",
  recent: "جديد في لمّة",
};

/** يحوّل حقل الاهتمامات الحر (نص أو JSON) إلى كلمات مفتاحية موحّدة. */
export function parseInterests(raw: string | null | undefined): string[] {
  if (!raw) return [];
  let values: string[] = [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) values = parsed.filter((v): v is string => typeof v === "string");
  } catch {
    values = raw.split(/[,،\n|]+/);
  }
  if (values.length === 0) values = raw.split(/[,،\n|]+/);
  const out = new Set<string>();
  for (const value of values) {
    const cleaned = normalizeHashtag(value.trim());
    if (cleaned.length >= 2 && cleaned.length <= 40) out.add(cleaned);
  }
  return Array.from(out).slice(0, 20);
}

/** هل يحتوي النص إحدى كلمات الاهتمام؟ */
export function textMatchesInterests(text: string | null | undefined, interests: string[]): boolean {
  if (!text || interests.length === 0) return false;
  const haystack = text.replace(/ـ/g, "").toLowerCase();
  return interests.some(interest => haystack.includes(interest));
}

/** يولّد معرّف رابط لاتيني آمن لمجتمع؛ يعيد نصاً فارغاً إن لم يصلح الاسم. */
export function slugifyCommunity(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export interface LammaStatsForAchievements {
  posts: number;
  likesReceived: number;
  commentsReceived: number;
  followers: number;
  repostsReceived: number;
  communitiesJoined: number;
  communitiesOwned: number;
  accountAgeDays: number;
}

export interface LammaAchievement {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  unlocked: boolean;
  /** نقاط تُضاف إلى رصيد المستخدم عند الفتح. */
  points: number;
}

const ACHIEVEMENT_DEFS: {
  id: string;
  title: string;
  description: string;
  metric: keyof LammaStatsForAchievements;
  target: number;
  points: number;
}[] = [
  { id: "first-post", title: "أول الكلام", description: "انشر أول منشور لك", metric: "posts", target: 1, points: 10 },
  { id: "writer", title: "صاحب قلم", description: "انشر 25 منشوراً", metric: "posts", target: 25, points: 50 },
  { id: "storyteller", title: "حكواتي لمّة", description: "انشر 100 منشور", metric: "posts", target: 100, points: 150 },
  { id: "liked", title: "محبوب", description: "احصد 50 إعجاباً على منشوراتك", metric: "likesReceived", target: 50, points: 40 },
  { id: "star", title: "نجم اللمّة", description: "احصد 500 إعجاب على منشوراتك", metric: "likesReceived", target: 500, points: 200 },
  { id: "talk", title: "مُحرّك النقاش", description: "استقبل 50 تعليقاً على منشوراتك", metric: "commentsReceived", target: 50, points: 60 },
  { id: "circle", title: "دائرة أصدقاء", description: "اجمع 10 متابعين", metric: "followers", target: 10, points: 30 },
  { id: "voice", title: "صوت مسموع", description: "اجمع 100 متابع", metric: "followers", target: 100, points: 150 },
  { id: "echo", title: "صدى", description: "أُعيد نشر منشوراتك 10 مرات", metric: "repostsReceived", target: 10, points: 60 },
  { id: "joiner", title: "ابن المجتمع", description: "انضم إلى 3 مجتمعات", metric: "communitiesJoined", target: 3, points: 20 },
  { id: "founder", title: "مؤسِّس", description: "أنشئ مجتمعاً خاصاً بك", metric: "communitiesOwned", target: 1, points: 40 },
  { id: "veteran", title: "من أهل الدار", description: "مرّ على حسابك 180 يوماً", metric: "accountAgeDays", target: 180, points: 80 },
];

/** يحسب الإنجازات من إحصاءات حقيقية — لا تُخزَّن، فلا تتعارض مع البيانات أبداً. */
export function computeAchievements(stats: LammaStatsForAchievements): LammaAchievement[] {
  return ACHIEVEMENT_DEFS.map(def => {
    const value = Math.max(0, Math.floor(stats[def.metric]));
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      current: Math.min(value, def.target),
      target: def.target,
      unlocked: value >= def.target,
      points: def.points,
    };
  });
}

export interface LammaLevel {
  level: number;
  title: string;
  points: number;
  /** نقاط بداية المستوى الحالي. */
  floor: number;
  /** نقاط بلوغ المستوى التالي؛ null عند آخر مستوى. */
  next: number | null;
}

const LEVELS: { min: number; title: string }[] = [
  { min: 0, title: "ضيف جديد" },
  { min: 50, title: "عضو فاعل" },
  { min: 150, title: "وجه معروف" },
  { min: 350, title: "صاحب حضور" },
  { min: 700, title: "من أعمدة لمّة" },
];

/** النقاط = مجموع نقاط الإنجازات المفتوحة. */
export function computeLevel(achievements: LammaAchievement[]): LammaLevel {
  const points = achievements.filter(a => a.unlocked).reduce((sum, a) => sum + a.points, 0);
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) if (points >= LEVELS[i].min) index = i;
  return {
    level: index + 1,
    title: LEVELS[index].title,
    points,
    floor: LEVELS[index].min,
    next: index + 1 < LEVELS.length ? LEVELS[index + 1].min : null,
  };
}
