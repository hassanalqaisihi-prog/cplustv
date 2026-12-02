import { integer, sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";

// قاعدة بيانات Cloudflare D1 (SQLite). التواريخ تُخزَّن كأختام زمنية بالثواني.
const now = () => new Date();

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = sqliteTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: text("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: text("email", { length: 320 }),
  loginMethod: text("loginMethod", { length: 64 }),
  role: text("role", { enum: ["user", "admin"] }).default("user").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
  lastSignedIn: integer("lastSignedIn", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// Channels settings (live stream, contact info)
export const channelSettings = sqliteTable("channel_settings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  settingKey: text("settingKey", { length: 64 }).notNull().unique(),
  settingValue: text("settingValue"),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

/** Ordered YouTube items that power the continuous, circular channel player. */
export const streamPlaylistItems = sqliteTable("stream_playlist_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** The existing URL column is retained for backwards compatibility and stores either a YouTube URL or an HLS manifest URL. */
  youtubeUrl: text("youtubeUrl", { length: 512 }).notNull(),
  /** Legacy YouTube id; HLS items use the stable sentinel "hls". */
  youtubeId: text("youtubeId", { length: 32 }).notNull(),
  /** Determines which playback engine the public player should use. */
  sourceType: text("sourceType", { enum: ["youtube", "hls", "facebook", "video", "iframe"] }).default("youtube").notNull(),
  title: text("title", { length: 255 }).notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  views: integer("views").default(0).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

export type StreamPlaylistItem = typeof streamPlaylistItems.$inferSelect;

/** Viewer-submitted reports about a live stream. Reports contain only the selected issue and optional bounded details. */
export const streamReports = sqliteTable("stream_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  streamItemId: integer("streamItemId"),
  streamTitle: text("streamTitle", { length: 255 }),
  sourceType: text("sourceType", { enum: ["youtube", "hls", "facebook", "video", "iframe"] }).default("youtube").notNull(),
  issueType: text("issueType", { enum: ["buffering", "no_video", "audio", "quality", "offline", "other"] }).notNull(),
  details: text("details", { length: 1000 }),
  status: text("status", { enum: ["new", "reviewing", "resolved", "dismissed"] }).default("new").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

export type StreamReport = typeof streamReports.$inferSelect;

// Videos published from admin panel
export const videos = sqliteTable("videos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  youtubeUrl: text("youtubeUrl", { length: 512 }).notNull(),
  youtubeId: text("youtubeId", { length: 32 }).notNull(),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  category: text("category", { length: 64 }).default("أخبار"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  views: integer("views").default(0).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

// Short-form reels (TikTok / Instagram / YouTube) published from admin panel
export const reels = sqliteTable("reels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  url: text("url", { length: 512 }).notNull(),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  platform: text("platform", { length: 32 }).notNull().default("youtube"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  clickCount: integer("clickCount").default(0).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

// News articles published from admin panel
export const news = sqliteTable("news", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  fullContent: text("fullContent"),
  /** JSON array of secondary editorial media: { url, caption? }. */
  mediaItemsJson: text("mediaItemsJson"),
  category: text("category", { length: 64 }).default("أخبار"),
  /** Optional editorial taxonomy used by public topic, province, and event pages. */
  topic: text("topic", { length: 128 }),
  province: text("province", { length: 128 }),
  event: text("event", { length: 128 }),
  contentType: text("contentType", { enum: ["خبر", "عاجل", "تحديث", "تقرير", "مقابلة"] }).default("خبر").notNull(),
  views: integer("views").default(0).notNull(),
  isInfographic: integer("isInfographic", { mode: "boolean" }).default(false).notNull(),
  /** A concise editorial framing line used by the standardized infographic card. */
  infographicLead: text("infographicLead", { length: 320 }),
  /** JSON array of verified points: { label, value }. */
  infographicFactsJson: text("infographicFactsJson"),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
  /** Future publish time in unix milliseconds (null = publish immediately when saved). */
  scheduledPublishAt: integer("scheduledPublishAt"),
});

// Custom news templates saved by admins
export const newsTemplates = sqliteTable("news_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name", { length: 128 }).notNull(),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  category: text("category", { length: 64 }).default("أخبار"),
  contentType: text("contentType", { enum: ["خبر", "عاجل", "تحديث", "تقرير", "مقابلة"] }).default("خبر").notNull(),
  isInfographic: integer("isInfographic", { mode: "boolean" }).default(false).notNull(),
  /** A concise editorial framing line used by the standardized infographic card. */
  infographicLead: text("infographicLead", { length: 320 }),
  /** JSON array of verified points: { label, value }. */
  infographicFactsJson: text("infographicFactsJson"),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export type NewsTemplate = typeof newsTemplates.$inferSelect;

// Breaking news ticker items
export const breakingNews = sqliteTable("breaking_news", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  headline: text("headline", { length: 512 }).notNull(),
  imageUrl: text("imageUrl"),
  newsUrl: text("newsUrl"),
  sortKey: integer("sortKey").default(0).notNull(),
  isActive: text("isActive", { enum: ["yes", "no"] }).default("yes").notNull(),
  telegramSent: text("telegramSent", { enum: ["yes", "no"] }).default("no").notNull(),
  instagramSent: text("instagramSent", { enum: ["yes", "no"] }).default("no").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

// Site visitors counter (one row per unique visitor session per day)
export const visitors = sqliteTable("visitors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitorId", { length: 64 }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

// Privacy-preserving aggregate conversion signals. No IP, identity, referrer,
// or free-form user input is stored: only the selected on-site action and time.
export const siteEvents = sqliteTable("site_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventType: text("eventType", { enum: ["open_live", "open_news", "open_program", "share_content", "welcome_follow_youtube", "welcome_follow_instagram", "welcome_follow_facebook", "welcome_follow_tiktok", "welcome_follow_click"] }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

// Comments next to the live stream
export const comments = sqliteTable("comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  author: text("author", { length: 64 }),
  text: text("text", { length: 1000 }).notNull(),
  replyText: text("replyText", { length: 1000 }),
  pinned: integer("pinned").default(0).notNull(),
  /** Verified Google/YouTube identity of the commenter (null = legacy anonymous) */
  googleSub: text("googleSub", { length: 128 }),
  authorPicture: text("authorPicture", { length: 512 }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

// TV programs with multiple episodes (each program has a list of episodes)
export const programs = sqliteTable("programs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  /** Episode id (or null) shown first as the recommended episode */
  recommendedEpisodeId: integer("recommendedEpisodeId"),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Editorial seasons belong to a program; legacy episodes may stay without a season. */
export const programSeasons = sqliteTable("program_seasons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  programId: integer("programId").notNull(),
  title: text("title", { length: 255 }).notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, (t) => ({
  programOrder: uniqueIndex("program_seasons_program_order").on(t.programId, t.sortOrder),
}));

export const programEpisodes = sqliteTable("program_episodes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  programId: integer("programId").notNull(),
  /** Null preserves episodes created before editorial seasons were introduced. */
  seasonId: integer("seasonId"),
  youtubeUrl: text("youtubeUrl", { length: 512 }).notNull(),
  youtubeId: text("youtubeId", { length: 32 }).notNull(),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  viewCount: integer("viewCount").default(0).notNull(),
  /** Day-of-week this episode airs, Arabic weekday name (e.g. "الاثنين", null = not scheduled) */
  broadcastDay: text("broadcastDay", { length: 24 }),
  /** Air time within the broadcast day, format "HH:mm" (e.g. "21:30") */
  broadcastTime: text("broadcastTime", { length: 5 }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export type Video = typeof videos.$inferSelect;
export type InsertVideo = typeof videos.$inferInsert;
export type Reel = typeof reels.$inferSelect;
export type InsertReel = typeof reels.$inferInsert;
export type NewsItem = typeof news.$inferSelect;
export type BreakingNewsItem = typeof breakingNews.$inferSelect;
export type ProgramSeason = typeof programSeasons.$inferSelect;

// Instagram auto-publish log for breaking news
export const instagramPublishLog = sqliteTable("instagram_publish_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  headline: text("headline").notNull(),
  status: text("status", { length: 32 }).default("pending").notNull(),
  message: text("message"),
  postedAt: integer("postedAt", { mode: "timestamp" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});
export type InstagramPublishLog = typeof instagramPublishLog.$inferSelect;

// Anonymous engagement reactions on news (like / thanks) — no login required.
// Dedup key uses a hashed device fingerprint so the counter reflects real reach.
export const newsReactions = sqliteTable("news_reactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  newsId: integer("newsId").notNull(),
  reactionType: text("reactionType", { enum: ["like", "thanks"] }).notNull(),
  deviceFingerprint: text("deviceFingerprint", { length: 64 }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export type NewsReaction = typeof newsReactions.$inferSelect;

// Interactive polls embedded inside a news article (X-style poll).
export const newsPolls = sqliteTable("news_polls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  newsId: integer("newsId").notNull(),
  question: text("question", { length: 255 }).notNull(),
  /** JSON array of options: { label: string; color?: string } */
  optionsJson: text("optionsJson").notNull(),
  isActive: integer("isActive", { mode: "boolean" }).default(true).notNull(),
  createdAt: integer("createdAt").notNull(),
});
export type NewsPoll = typeof newsPolls.$inferSelect;

export const newsPollVotes = sqliteTable("news_poll_votes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pollId: integer("pollId").notNull(),
  optionIndex: integer("optionIndex").notNull(),
  deviceFingerprint: text("deviceFingerprint", { length: 64 }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});
export type NewsPollVote = typeof newsPollVotes.$inferSelect;

// Content creator academy (courses + lessons, same pattern as programs)
export const academyCourses = sqliteTable("academy_courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name", { length: 255 }).notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  recommendedLessonId: integer("recommendedLessonId"),
  createdAt: integer("createdAt").notNull(),
  updatedAt: integer("updatedAt").notNull(),
});

export const academyLessons = sqliteTable("academy_lessons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  courseId: integer("courseId").notNull(),
  youtubeUrl: text("youtubeUrl", { length: 512 }).notNull(),
  youtubeId: text("youtubeId", { length: 50 }).notNull(),
  title: text("title", { length: 255 }).notNull(),
  description: text("description"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  views: integer("views").default(0).notNull(),
  createdAt: integer("createdAt").notNull(),
});

// Comments on news detail pages (with likes & nested replies)
export const newsComments = sqliteTable("news_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  newsId: integer("newsId").notNull(),
  authorName: text("authorName", { length: 255 }),
  body: text("body").notNull(),
  likeCount: integer("likeCount").default(0).notNull(),
  parentId: integer("parentId"),
  createdAt: integer("createdAt").notNull(),
});

// Visitor submissions (news tips / eyewitness media sent to Telegram)
export const contactSubmissions = sqliteTable("contact_submissions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  authorName: text("authorName", { length: 255 }),
  body: text("body").notNull(),
  contactInfo: text("contactInfo", { length: 255 }),
  fileName: text("fileName", { length: 512 }),
  fileUrl: text("fileUrl"),
  telegramSent: integer("telegramSent").default(0).notNull(),
  createdAt: integer("createdAt").notNull(),
});


// Ad slots (top / mid / bottom) — image ads or AdSense code
export const ads = sqliteTable("ads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title", { length: 255 }).notNull(),
  positionKey: text("positionKey", { length: 50 }).notNull(),
  linkUrl: text("linkUrl"),
  imageUrl: text("imageUrl"),
  adSenseCode: text("adSenseCode"),
  body: text("body"),
  viewsCount: integer("viewsCount").default(0).notNull(),
  isActive: integer("isActive").default(1).notNull(),
  createdAt: integer("createdAt").notNull(),
});

export type AcademyCourse = typeof academyCourses.$inferSelect;
export type InsertAcademyCourse = typeof academyCourses.$inferInsert;
export type AcademyLesson = typeof academyLessons.$inferSelect;
export type InsertAcademyLesson = typeof academyLessons.$inferInsert;
export type NewsComment = typeof newsComments.$inferSelect;
export type InsertNewsComment = typeof newsComments.$inferInsert;
export type ContactSubmission = typeof contactSubmissions.$inferSelect;
export type Ad = typeof ads.$inferSelect;
export type InsertAd = typeof ads.$inferInsert;
// Admin activity audit log: who added/edited/deleted which content and when.
export const adminActivityLog = sqliteTable("admin_activity_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Actor: "admin" for the admin panel owner session. */
  actor: text("actor", { length: 64 }).notNull().default("admin"),
  /** Action performed: create / update / delete / reorder / login / settings / stream */
  action: text("action", { length: 32 }).notNull(),
  /** Content type affected: news / video / reel / program / episode / breaking / stream / settings / ... */
  targetType: text("targetType", { length: 32 }).notNull(),
  /** Identifier of the affected row when available. */
  targetId: integer("targetId"),
  /** Concise human-readable description of what changed (Arabic). */
  summary: text("summary", { length: 512 }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export type Visitor = typeof visitors.$inferSelect;
export type AdminActivityEntry = typeof adminActivityLog.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type InsertProgram = typeof programs.$inferInsert;
export type ProgramEpisode = typeof programEpisodes.$inferSelect;
export type InsertProgramEpisode = typeof programEpisodes.$inferInsert;

// Web push subscriptions for end users (Google login + browser notifications)
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId"),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh", { length: 255 }).notNull(),
  authKey: text("authKey", { length: 255 }).notNull(),
  userAgent: text("userAgent", { length: 512 }),
  /** Optional category preferences; defaults preserve existing opt-ins. */
  breakingNewsEnabled: integer("breakingNewsEnabled", { mode: "boolean" }).default(true).notNull(),
  programAlertsEnabled: integer("programAlertsEnabled", { mode: "boolean" }).default(true).notNull(),
  importantStreamAlertsEnabled: integer("importantStreamAlertsEnabled", { mode: "boolean" }).default(true).notNull(),
  createdAt: integer("createdAt").notNull(),
});

/**
 * "ذكّرني بالبث" (Stream Reminders).
 * Visitors/members who opt in receive a Web Push notification the moment
 * the channel goes live (isLive=true saved from the admin panel).
 * One row per endpoint (unique), so repeat opt-ins update the same row.
 */
export const streamReminders = sqliteTable("stream_reminders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  endpoint: text("endpoint", { length: 767 }).notNull(),
  p256dh: text("p256dh", { length: 255 }).notNull(),
  authKey: text("authKey", { length: 255 }).notNull(),
  /** Local member id when the reminder was set while signed in (optional) */
  memberId: text("memberId", { length: 64 }),
  createdAt: integer("createdAt").notNull(),
  updatedAt: integer("updatedAt"),
}, t => ({
  streamReminderEndpointKey: uniqueIndex("stream_reminder_endpoint_unique").on(t.endpoint),
}));
export type StreamReminder = typeof streamReminders.$inferSelect;


// ============================================================
// قسم لمة — الشبكة الاجتماعية العراقية داخل الموقع
// بدون فيديوهات وبدون قصص (Stories)
// ============================================================

export const lammaUsers = sqliteTable("lamma_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username", { length: 40 }).notNull(),
  displayName: text("displayName", { length: 80 }).notNull(),
  email: text("email", { length: 320 }),
  passwordHash: text("passwordHash", { length: 255 }).notNull(),
  passwordSalt: text("passwordSalt", { length: 64 }),
  bio: text("bio"),
  externalLink: text("externalLink", { length: 255 }),
  whatsapp: text("whatsapp", { length: 20 }),
  profession: text("profession", { length: 100 }),
  city: text("city", { length: 100 }),
  interests: text("interests"),
  socialLinks: text("socialLinks"),
  profilePrivacy: text("profilePrivacy"),
  coverVideoUrl: text("coverVideoUrl"),
  coverMotionEnabled: integer("coverMotionEnabled", { mode: "boolean" }).default(true).notNull(),
  followNotifyDefault: integer("followNotifyDefault", { mode: "boolean" }).default(true).notNull(),
  lastSeenPrivacy: text("lastSeenPrivacy", { enum: ["everyone", "followers", "none"] }).default("everyone").notNull(),
  profileViewsCount: integer("profileViewsCount").default(0).notNull(),
  avatarUrl: text("avatarUrl"),
  coverImage: text("coverImage"),
  verified: text("verified", { enum: ["none", "bronze", "silver", "blue", "gold"] }).default("bronze").notNull(),
  isBanned: integer("isBanned", { mode: "boolean" }).default(false).notNull(),
  mentionPrivacy: text("mentionPrivacy", { enum: ["everyone", "followers", "none"] }).default("everyone").notNull(),
  storyQuickReplies: text("storyQuickReplies"),
  storyStyleTemplates: text("storyStyleTemplates"),
  recoveryCode: text("recoveryCode", { length: 10 }),
  recoveryExpiresAt: integer("recoveryExpiresAt", { mode: "timestamp" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
}, t => ({
  lammaUsernameUnique: uniqueIndex("lamma_user_username_unique").on(t.username),
}));

export const lammaBlocks = sqliteTable("lamma_blocks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  blockerId: integer("blockerId").notNull(),
  blockedUserId: integer("blockedUserId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaBlockUnique: uniqueIndex("lamma_block_unique").on(t.blockerId, t.blockedUserId),
}));

export const lammaSessions = sqliteTable("lamma_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  token: text("token", { length: 128 }).notNull(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaSessionTokenUnique: uniqueIndex("lamma_session_token_unique").on(t.token),
}));

export const lammaStories = sqliteTable("lamma_stories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  mediaUrl: text("mediaUrl").notNull(),
  mediaType: text("mediaType", { enum: ["image", "video"] }).default("image").notNull(),
  caption: text("caption", { length: 280 }),
  /** Additive lifecycle state; legacy stories remain published by default. */
  status: text("status", { enum: ["draft", "scheduled", "published", "archived"] }).default("published").notNull(),
  scheduledAt: integer("scheduledAt", { mode: "timestamp" }),
  scheduleCronTaskUid: text("scheduleCronTaskUid", { length: 65 }),
  interactiveType: text("interactiveType", { enum: ["none", "poll", "question", "sticker"] }).default("none").notNull(),
  interactiveData: text("interactiveData"),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Privacy-aware unique viewer events for story analytics; rows are never deleted. */
export const lammaStoryViews = sqliteTable("lamma_story_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  storyId: integer("storyId").notNull(),
  viewerId: integer("viewerId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  storyViewerUnique: uniqueIndex("lamma_story_view_story_viewer_unique").on(t.storyId, t.viewerId),
}));

/** Non-destructive story reactions and short replies; records are retained for moderation history. */
export const lammaStoryInteractions = sqliteTable("lamma_story_interactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  storyId: integer("storyId").notNull(),
  actorId: integer("actorId").notNull(),
  kind: text("kind", { enum: ["reaction", "reply", "vote", "question"] }).notNull(),
  reaction: text("reaction", { length: 16 }),
  replyText: text("replyText", { length: 500 }),
  /** Additive response payload for story polls/questions; original interaction rows remain intact. */
  responseValue: text("responseValue", { length: 500 }),
  isHidden: integer("isHidden", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Per-story aggregate counters; maintained additively from immutable view/interaction events. */
export const lammaStoryAnalytics = sqliteTable("lamma_story_analytics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  storyId: integer("storyId").notNull(),
  ownerId: integer("ownerId").notNull(),
  completionCount: integer("completionCount").default(0).notNull(),
  exitCount: integer("exitCount").default(0).notNull(),
  reactionCount: integer("reactionCount").default(0).notNull(),
  replyCount: integer("replyCount").default(0).notNull(),
  voteCount: integer("voteCount").default(0).notNull(),
  questionCount: integer("questionCount").default(0).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
}, t => ({ storyUnique: uniqueIndex("lamma_story_analytics_story_unique").on(t.storyId) }));

/** Reusable story blueprints; source media and interaction JSON are copied by explicit user action. */
export const lammaStoryTemplates = sqliteTable("lamma_story_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  name: text("name", { length: 120 }).notNull(),
  mediaUrl: text("mediaUrl").notNull(),
  mediaType: text("mediaType", { enum: ["image", "video"] }).default("image").notNull(),
  caption: text("caption", { length: 280 }),
  interactiveType: text("interactiveType", { enum: ["none", "poll", "question", "sticker"] }).default("none").notNull(),
  interactiveData: text("interactiveData"),
  isArchived: integer("isArchived", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

/** User-owned recurring schedules; pausing/cancelling retains the schedule record and history. */
export const lammaStorySchedules = sqliteTable("lamma_story_schedules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  templateId: integer("templateId").notNull(),
  recurrence: text("recurrence", { enum: ["daily", "weekly", "monthly"] }).notNull(),
  nextRunAt: integer("nextRunAt", { mode: "timestamp" }).notNull(),
  status: text("status", { enum: ["active", "paused", "cancelled"] }).default("active").notNull(),
  taskUid: text("taskUid", { length: 65 }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

/** Explicit per-user opt-in for story poll/question browser push alerts. */
export const lammaStoryPushPreferences = sqliteTable("lamma_story_push_preferences", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).default(false).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
}, t => ({ userUnique: uniqueIndex("lamma_story_push_preferences_user_unique").on(t.userId) }));

/** Delivery attempts for opt-in story push alerts; retained for transparent user history. */
export const lammaStoryPushDeliveries = sqliteTable("lamma_story_push_deliveries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  storyId: integer("storyId").notNull(),
  kind: text("kind", { enum: ["vote", "question"] }).notNull(),
  status: text("status", { enum: ["pending", "sent", "failed"] }).default("pending").notNull(),
  endpointHint: text("endpointHint", { length: 120 }),
  errorMessage: text("errorMessage", { length: 500 }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  completedAt: integer("completedAt", { mode: "timestamp" }),
});

export const lammaProfileProjects = sqliteTable("lamma_profile_projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  title: text("title", { length: 120 }).notNull(),
  description: text("description"),
  url: text("url", { length: 500 }),
  imageUrl: text("imageUrl"),
  isArchived: integer("isArchived", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaPosts = sqliteTable("lamma_posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  text: text("text"),
  imageUrl: text("imageUrl"),
  likesCount: integer("likesCount").default(0).notNull(),
  commentsCount: integer("commentsCount").default(0).notNull(),
  savesCount: integer("savesCount").default(0).notNull(),
  backgroundImage: text("backgroundImage", { enum: [
    "bg1", "bg2", "bg3", "bg4", "bg5", "bg6",
    "bg7", "bg8", "bg9", "bg10",
  ] }),
  isArchived: integer("isArchived", { mode: "boolean" }).default(false).notNull(),
  isPinned: integer("isPinned", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaPostEdits = sqliteTable("lamma_post_edits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("postId").notNull(),
  oldText: text("oldText"),
  oldImageUrl: text("oldImageUrl"),
  oldBackgroundImage: text("oldBackgroundImage", { length: 20 }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaComments = sqliteTable("lamma_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("postId").notNull(),
  userId: integer("userId").notNull(),
  parentId: integer("parentId"),
  text: text("text"),
  likesCount: integer("likesCount").default(0).notNull(),
  mediaUrl: text("mediaUrl"),
  mediaType: text("mediaType", { enum: ["image", "audio"] }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

export const lammaLikes = sqliteTable("lamma_likes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  postId: integer("postId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaLikeUnique: uniqueIndex("lamma_like_user_post_unique").on(t.userId, t.postId),
}));

export const lammaCommentLikes = sqliteTable("lamma_comment_likes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  commentId: integer("commentId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaCommentLikeUnique: uniqueIndex("lamma_comment_like_unique").on(t.userId, t.commentId),
}));

export const lammaFollows = sqliteTable("lamma_follows", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  followerId: integer("followerId").notNull(),
  followingId: integer("followingId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaFollowUnique: uniqueIndex("lamma_follow_unique").on(t.followerId, t.followingId),
}));

export const lammaSaves = sqliteTable("lamma_saves", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  postId: integer("postId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaSaveUnique: uniqueIndex("lamma_save_unique").on(t.userId, t.postId),
}));

export const lammaReports = sqliteTable("lamma_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reporterId: integer("reporterId").notNull(),
  reportedUserId: integer("reportedUserId"),
  postId: integer("postId"),
  commentId: integer("commentId"),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["open", "reviewed", "resolved"] }).default("open").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export type LammaUser = typeof lammaUsers.$inferSelect;
export type LammaSession = typeof lammaSessions.$inferSelect;
export type LammaPost = typeof lammaPosts.$inferSelect;
export type LammaPostEdit = typeof lammaPostEdits.$inferSelect;
export type LammaComment = typeof lammaComments.$inferSelect;
export type LammaFollow = typeof lammaFollows.$inferSelect;
export type LammaReport = typeof lammaReports.$inferSelect;
export type LammaGroup = typeof lammaGroups.$inferSelect;
export type LammaGroupMember = typeof lammaGroupMembers.$inferSelect;
export type LammaMessage = typeof lammaMessages.$inferSelect;
export type LammaChatSummary = typeof lammaChatSummaries.$inferSelect;
export type LammaMessagePoll = typeof lammaMessagePolls.$inferSelect;
export type LammaMessageReaction = typeof lammaMessageReactions.$inferSelect;
export type LammaMessagePollVote = typeof lammaMessagePollVotes.$inferSelect;

export const lammaGroups = sqliteTable("lamma_groups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name", { length: 255 }).notNull(),
  imageUrl: text("imageUrl"),
  createdBy: integer("createdBy").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaGroupMembers = sqliteTable("lamma_group_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: integer("groupId").notNull(),
  userId: integer("userId").notNull(),
  role: text("role", { enum: ["admin", "member"] }).default("member").notNull(),
  joinedAt: integer("joinedAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaMessages = sqliteTable("lamma_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  senderId: integer("senderId").notNull(),
  /** If null, this is a group message. */
  receiverId: integer("receiverId"),
  /** If null, this is a direct message. */
  groupId: integer("groupId"),
  text: text("text"),
  /** Media type: image / audio */
  mediaType: text("mediaType", { enum: ["image", "audio"] }),
  mediaUrl: text("mediaUrl"),
  /** For audio messages: JSON of waveform data or duration */
  mediaMeta: text("mediaMeta", { mode: "json" }),
  /** Optional message this message directly replies to; original messages remain unchanged. */
  replyToMessageId: integer("replyToMessageId"),
  /** Message lifecycle metadata; hiding is soft and preserves the original row. */
  editedAt: integer("editedAt", { mode: "timestamp" }),
  hiddenAt: integer("hiddenAt", { mode: "timestamp" }),
  readAt: integer("readAt", { mode: "timestamp" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Non-destructive edit history for messages. Every previous version remains available. */
export const lammaMessageEdits = sqliteTable("lamma_message_edits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: integer("messageId").notNull(),
  editorId: integer("editorId").notNull(),
  previousText: text("previousText"),
  previousMediaUrl: text("previousMediaUrl"),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Messages and polls pinned in a group; unpinning removes only this pin record. */
export const lammaGroupPins = sqliteTable("lamma_group_pins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: integer("groupId").notNull(),
  targetType: text("targetType", { enum: ["message", "poll"] }).notNull(),
  targetId: integer("targetId").notNull(),
  pinnedBy: integer("pinnedBy").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  targetUnique: uniqueIndex("lamma_group_pin_target_unique").on(t.groupId, t.targetType, t.targetId),
}));
/** Per-user acknowledgement state for pinned items; this is additive and non-destructive. */
export const lammaGroupPinReads = sqliteTable("lamma_group_pin_reads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pinId: integer("pinId").notNull(),
  groupId: integer("groupId").notNull(),
  userId: integer("userId").notNull(),
  readAt: integer("readAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  userPinUnique: uniqueIndex("lamma_group_pin_read_user_pin_unique").on(t.pinId, t.userId),
}));

/** AI-generated summaries for chat conversations. */
/** Interactive polls attached to group-chat messages. Existing messages remain untouched. */
export const lammaMessagePolls = sqliteTable("lamma_message_polls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: integer("messageId").notNull(),
  groupId: integer("groupId").notNull(),
  createdBy: integer("createdBy").notNull(),
  question: text("question", { length: 500 }).notNull(),
  optionsJson: text("optionsJson").notNull(),
  isClosed: integer("isClosed", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  messageUnique: uniqueIndex("lamma_message_poll_message_unique").on(t.messageId),
}));

/** Durable emoji reactions; rows are additive and never remove the message itself. */
export const lammaMessageReactions = sqliteTable("lamma_message_reactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: integer("messageId").notNull(),
  userId: integer("userId").notNull(),
  emoji: text("emoji", { length: 16 }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  userEmojiUnique: uniqueIndex("lamma_message_reaction_user_emoji_unique").on(t.messageId, t.userId, t.emoji),
}));

/** One vote per member per poll. Changing a vote updates this row rather than deleting chat data. */
export const lammaMessagePollVotes = sqliteTable("lamma_message_poll_votes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  pollId: integer("pollId").notNull(),
  userId: integer("userId").notNull(),
  optionIndex: integer("optionIndex").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
}, t => ({
  pollUserUnique: uniqueIndex("lamma_message_poll_vote_poll_user_unique").on(t.pollId, t.userId),
}));

export const lammaChatSummaries = sqliteTable("lamma_chat_summaries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** For DM summaries, both user IDs are stored in a sorted JSON array or similar logic. 
   * For simplicity, we'll use targetUserId (DM) or groupId.
   */
  userId: integer("userId").notNull(),
  targetUserId: integer("targetUserId"),
  groupId: integer("groupId"),
  summary: text("summary").notNull(),
  lastMessageId: integer("lastMessageId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Additive AI results for individual voice messages; original media is never changed or removed. */
export const lammaVoiceSummaries = sqliteTable("lamma_voice_summaries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: integer("messageId").notNull(),
  userId: integer("userId").notNull(),
  transcript: text("transcript").notNull(),
  summary: text("summary").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  messageUserUnique: uniqueIndex("lamma_voice_summary_message_user_unique").on(t.messageId, t.userId),
}));
export const lammaNotifications = sqliteTable("lamma_notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  actorId: integer("actorId").notNull(),
  type: text("type", { enum: ["like", "comment", "follow", "message", "post_reply", "verified_upgrade", "ad_approved", "ad_rejected", "mention", "story_reaction", "story_reply", "story_vote", "story_question"] }).notNull(),
  text: text("text"),
  postId: integer("postId"),
  commentId: integer("commentId"),
  readAt: integer("readAt", { mode: "timestamp" }),
  metadata: text("metadata", { mode: "json" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/** Blue-verified users' commercial ad requests, moderated by the site owner. */
export const lammaAdRequests = sqliteTable("lamma_ad_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  projectName: text("projectName", { length: 120 }).notNull(),
  body: text("body").notNull(),
  imageUrl: text("imageUrl"),
  duration: text("duration", { enum: ["3days", "week", "month"] }).notNull(),
  status: text("status", { enum: ["pending", "approved", "rejected", "expired"] }).default("pending").notNull(),
  decidedAt: integer("decidedAt", { mode: "timestamp" }),
  expiresAt: integer("expiresAt", { mode: "timestamp" }),
  /** The created sitewide ad row id after approval (NULL until approved). */
  adId: integer("adId"),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).$onUpdateFn(now).notNull(),
});

/** Single-row site-wide Lamma maintenance announcement (owner-controlled). */
/** Immutable status transitions for the blue-tier advertising review queue. */
export const lammaAdReviewEvents = sqliteTable("lamma_ad_review_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requestId: integer("requestId").notNull(),
  actorUserId: integer("actorUserId"),
  fromStatus: text("fromStatus", { length: 20 }).notNull(),
  toStatus: text("toStatus", { length: 20 }).notNull(),
  note: text("note"),
  positionKey: text("positionKey", { length: 20 }),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaMaintenance = sqliteTable("lamma_maintenance", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(false),
  title: text("title", { length: 200 }),
  imageUrl: text("image_url"),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

/**
 * سجل عمليات إداري دائم (audit log) — لا يُمس نهائيًا بأي تحديث أو صيانة للموقع.
 * يسجل كل إجراء إداري خطير على حسابات المستخدمين (حذف/حظر/حذف جماعي/صيانة) مع الفاعل والوقت والتفاصيل،
 * لضمان المساءلة الكاملة وعدم ضياع أي إجراء مهما كانت ظروف التحديث.
 */
export const lammaAuditLog = sqliteTable("lamma_audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** نوع الإجراء: delete-user / bulk-ban / bulk-unban / bulk-delete / maintenance-toggle */
  action: text("action", { length: 40 }).notNull(),
  actorUserId: integer("actor_user_id"),
  actorName: text("actor_name", { length: 120 }),
  /** تفاصيل إضافية نصية: عدد المتأثرين، اسم المستخدم المحذوف، نتيجة الإجراء */
  details: text("details"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(now).notNull(),
});

export const lammaMentions = sqliteTable("lamma_mentions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("postId"),
  commentId: integer("commentId"),
  mentionedUserId: integer("mentionedUserId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaMentionPostUnique: uniqueIndex("lamma_mention_post_unique").on(t.postId, t.mentionedUserId),
  lammaMentionCommentUnique: uniqueIndex("lamma_mention_comment_unique").on(t.commentId, t.mentionedUserId),
}));

export const lammaPresence = sqliteTable("lamma_presence", {
  userId: integer("userId").primaryKey(),
  lastSeenAt: integer("lastSeenAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
  typingUntil: integer("typingUntil", { mode: "timestamp" }),
  typingTo: integer("typingTo"),
});

export type LammaPresence = typeof lammaPresence.$inferSelect;

// ============================================================
// لَمّة — المزايا الاجتماعية الموسّعة (إضافات مستقلة، لا تمسّ الجداول السابقة)
// ============================================================

/** إعادة نشر منشور؛ وجود quoteText يجعلها «اقتباساً» مع تعليق. */
export const lammaReposts = sqliteTable("lamma_reposts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  postId: integer("postId").notNull(),
  quoteText: text("quoteText"),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaRepostUnique: uniqueIndex("lamma_repost_user_post_unique").on(t.userId, t.postId),
}));

/** مجتمعات الاهتمامات العامة داخل لَمّة (غير مجموعات الرسائل). */
export const lammaCommunities = sqliteTable("lamma_communities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug", { length: 60 }).notNull(),
  name: text("name", { length: 80 }).notNull(),
  description: text("description"),
  category: text("category", { enum: ["tech", "photo", "sports", "news", "design", "games", "culture", "business", "other"] }).default("other").notNull(),
  coverImage: text("coverImage"),
  ownerId: integer("ownerId").notNull(),
  membersCount: integer("membersCount").default(0).notNull(),
  postsCount: integer("postsCount").default(0).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaCommunitySlugUnique: uniqueIndex("lamma_community_slug_unique").on(t.slug),
}));

export const lammaCommunityMembers = sqliteTable("lamma_community_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  communityId: integer("communityId").notNull(),
  userId: integer("userId").notNull(),
  role: text("role", { enum: ["owner", "member"] }).default("member").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaCommunityMemberUnique: uniqueIndex("lamma_community_member_unique").on(t.communityId, t.userId),
}));

/** ربط منشور بمجتمع؛ المنشور نفسه يبقى في lamma_posts بكل مزاياه. */
export const lammaCommunityPosts = sqliteTable("lamma_community_posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  communityId: integer("communityId").notNull(),
  postId: integer("postId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
}, t => ({
  lammaCommunityPostUnique: uniqueIndex("lamma_community_post_unique").on(t.postId),
}));

export type LammaRepost = typeof lammaReposts.$inferSelect;
export type LammaCommunity = typeof lammaCommunities.$inferSelect;

/** صور إضافية للمنشور متعدد الصور؛ الصورة الأولى تبقى في lamma_posts.imageUrl. */
export const lammaPostImages = sqliteTable("lamma_post_images", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("postId").notNull(),
  url: text("url").notNull(),
  position: integer("position").default(0).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).$defaultFn(now).notNull(),
});
