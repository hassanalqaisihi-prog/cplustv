-- CPlus TV — مخطط قاعدة Cloudflare D1 (مولَّد من drizzle/schema.ts)
-- آمن لإعادة التشغيل: CREATE ... IF NOT EXISTS

CREATE TABLE IF NOT EXISTS `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`openId` text NOT NULL,
	`name` text,
	`email` text,
	`loginMethod` text,
	`role` text NOT NULL DEFAULT 'user',
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`lastSignedIn` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `users_openId_unique` ON `users` (`openId`);

CREATE TABLE IF NOT EXISTS `channel_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`settingKey` text NOT NULL,
	`settingValue` text,
	`updatedAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `channel_settings_settingKey_unique` ON `channel_settings` (`settingKey`);

CREATE TABLE IF NOT EXISTS `stream_playlist_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`youtubeUrl` text NOT NULL,
	`youtubeId` text NOT NULL,
	`sourceType` text NOT NULL DEFAULT 'youtube',
	`title` text NOT NULL,
	`sortOrder` integer NOT NULL DEFAULT 0,
	`views` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `stream_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`streamItemId` integer,
	`streamTitle` text,
	`sourceType` text NOT NULL DEFAULT 'youtube',
	`issueType` text NOT NULL,
	`details` text,
	`status` text NOT NULL DEFAULT 'new',
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `videos` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`youtubeUrl` text NOT NULL,
	`youtubeId` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`category` text DEFAULT 'أخبار',
	`sortOrder` integer NOT NULL DEFAULT 0,
	`views` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `reels` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`platform` text NOT NULL DEFAULT 'youtube',
	`sortOrder` integer NOT NULL DEFAULT 0,
	`clickCount` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `news` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`title` text NOT NULL,
	`description` text,
	`imageUrl` text,
	`fullContent` text,
	`mediaItemsJson` text,
	`category` text DEFAULT 'أخبار',
	`topic` text,
	`province` text,
	`event` text,
	`contentType` text NOT NULL DEFAULT 'خبر',
	`views` integer NOT NULL DEFAULT 0,
	`isInfographic` integer NOT NULL DEFAULT 0,
	`infographicLead` text,
	`infographicFactsJson` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`scheduledPublishAt` integer
);

CREATE TABLE IF NOT EXISTS `news_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`name` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`imageUrl` text,
	`category` text DEFAULT 'أخبار',
	`contentType` text NOT NULL DEFAULT 'خبر',
	`isInfographic` integer NOT NULL DEFAULT 0,
	`infographicLead` text,
	`infographicFactsJson` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `breaking_news` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`headline` text NOT NULL,
	`imageUrl` text,
	`newsUrl` text,
	`sortKey` integer NOT NULL DEFAULT 0,
	`isActive` text NOT NULL DEFAULT 'yes',
	`telegramSent` text NOT NULL DEFAULT 'no',
	`instagramSent` text NOT NULL DEFAULT 'no',
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `visitors` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`visitorId` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `site_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`eventType` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`author` text,
	`text` text NOT NULL,
	`replyText` text,
	`pinned` integer NOT NULL DEFAULT 0,
	`googleSub` text,
	`authorPicture` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `programs` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`title` text NOT NULL,
	`description` text,
	`imageUrl` text,
	`sortOrder` integer NOT NULL DEFAULT 0,
	`recommendedEpisodeId` integer,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `program_seasons` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`programId` integer NOT NULL,
	`title` text NOT NULL,
	`sortOrder` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `program_seasons_program_order` ON `program_seasons` (`programId`, `sortOrder`);

CREATE TABLE IF NOT EXISTS `program_episodes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`programId` integer NOT NULL,
	`seasonId` integer,
	`youtubeUrl` text NOT NULL,
	`youtubeId` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`sortOrder` integer NOT NULL DEFAULT 0,
	`viewCount` integer NOT NULL DEFAULT 0,
	`broadcastDay` text,
	`broadcastTime` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `instagram_publish_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`headline` text NOT NULL,
	`status` text NOT NULL DEFAULT 'pending',
	`message` text,
	`postedAt` integer,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `news_reactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`newsId` integer NOT NULL,
	`reactionType` text NOT NULL,
	`deviceFingerprint` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `news_polls` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`newsId` integer NOT NULL,
	`question` text NOT NULL,
	`optionsJson` text NOT NULL,
	`isActive` integer NOT NULL DEFAULT 1,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `news_poll_votes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`pollId` integer NOT NULL,
	`optionIndex` integer NOT NULL,
	`deviceFingerprint` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `academy_courses` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`name` text NOT NULL,
	`description` text,
	`imageUrl` text,
	`sortOrder` integer NOT NULL DEFAULT 0,
	`recommendedLessonId` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `academy_lessons` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`courseId` integer NOT NULL,
	`youtubeUrl` text NOT NULL,
	`youtubeId` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`sortOrder` integer NOT NULL DEFAULT 0,
	`views` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `news_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`newsId` integer NOT NULL,
	`authorName` text,
	`body` text NOT NULL,
	`likeCount` integer NOT NULL DEFAULT 0,
	`parentId` integer,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `contact_submissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`authorName` text,
	`body` text NOT NULL,
	`contactInfo` text,
	`fileName` text,
	`fileUrl` text,
	`telegramSent` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `ads` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`title` text NOT NULL,
	`positionKey` text NOT NULL,
	`linkUrl` text,
	`imageUrl` text,
	`adSenseCode` text,
	`body` text,
	`viewsCount` integer NOT NULL DEFAULT 0,
	`isActive` integer NOT NULL DEFAULT 1,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `admin_activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`actor` text NOT NULL DEFAULT 'admin',
	`action` text NOT NULL,
	`targetType` text NOT NULL,
	`targetId` integer,
	`summary` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `push_subscriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`authKey` text NOT NULL,
	`userAgent` text,
	`breakingNewsEnabled` integer NOT NULL DEFAULT 1,
	`programAlertsEnabled` integer NOT NULL DEFAULT 1,
	`importantStreamAlertsEnabled` integer NOT NULL DEFAULT 1,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `stream_reminders` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`authKey` text NOT NULL,
	`memberId` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer
);

CREATE UNIQUE INDEX IF NOT EXISTS `stream_reminder_endpoint_unique` ON `stream_reminders` (`endpoint`);

CREATE TABLE IF NOT EXISTS `lamma_users` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`username` text NOT NULL,
	`displayName` text NOT NULL,
	`email` text,
	`passwordHash` text NOT NULL,
	`passwordSalt` text,
	`bio` text,
	`externalLink` text,
	`whatsapp` text,
	`profession` text,
	`city` text,
	`interests` text,
	`socialLinks` text,
	`profilePrivacy` text,
	`coverVideoUrl` text,
	`coverMotionEnabled` integer NOT NULL DEFAULT 1,
	`followNotifyDefault` integer NOT NULL DEFAULT 1,
	`lastSeenPrivacy` text NOT NULL DEFAULT 'everyone',
	`profileViewsCount` integer NOT NULL DEFAULT 0,
	`avatarUrl` text,
	`coverImage` text,
	`verified` text NOT NULL DEFAULT 'bronze',
	`isBanned` integer NOT NULL DEFAULT 0,
	`mentionPrivacy` text NOT NULL DEFAULT 'everyone',
	`storyQuickReplies` text,
	`storyStyleTemplates` text,
	`recoveryCode` text,
	`recoveryExpiresAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_user_username_unique` ON `lamma_users` (`username`);

CREATE TABLE IF NOT EXISTS `lamma_blocks` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`blockerId` integer NOT NULL,
	`blockedUserId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_block_unique` ON `lamma_blocks` (`blockerId`, `blockedUserId`);

CREATE TABLE IF NOT EXISTS `lamma_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`token` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_session_token_unique` ON `lamma_sessions` (`token`);

CREATE TABLE IF NOT EXISTS `lamma_stories` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`mediaUrl` text NOT NULL,
	`mediaType` text NOT NULL DEFAULT 'image',
	`caption` text,
	`status` text NOT NULL DEFAULT 'published',
	`scheduledAt` integer,
	`scheduleCronTaskUid` text,
	`interactiveType` text NOT NULL DEFAULT 'none',
	`interactiveData` text,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_story_views` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`storyId` integer NOT NULL,
	`viewerId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_story_view_story_viewer_unique` ON `lamma_story_views` (`storyId`, `viewerId`);

CREATE TABLE IF NOT EXISTS `lamma_story_interactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`storyId` integer NOT NULL,
	`actorId` integer NOT NULL,
	`kind` text NOT NULL,
	`reaction` text,
	`replyText` text,
	`responseValue` text,
	`isHidden` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_story_analytics` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`storyId` integer NOT NULL,
	`ownerId` integer NOT NULL,
	`completionCount` integer NOT NULL DEFAULT 0,
	`exitCount` integer NOT NULL DEFAULT 0,
	`reactionCount` integer NOT NULL DEFAULT 0,
	`replyCount` integer NOT NULL DEFAULT 0,
	`voteCount` integer NOT NULL DEFAULT 0,
	`questionCount` integer NOT NULL DEFAULT 0,
	`updatedAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_story_analytics_story_unique` ON `lamma_story_analytics` (`storyId`);

CREATE TABLE IF NOT EXISTS `lamma_story_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`name` text NOT NULL,
	`mediaUrl` text NOT NULL,
	`mediaType` text NOT NULL DEFAULT 'image',
	`caption` text,
	`interactiveType` text NOT NULL DEFAULT 'none',
	`interactiveData` text,
	`isArchived` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_story_schedules` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`templateId` integer NOT NULL,
	`recurrence` text NOT NULL,
	`nextRunAt` integer NOT NULL,
	`status` text NOT NULL DEFAULT 'active',
	`taskUid` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_story_push_preferences` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`enabled` integer NOT NULL DEFAULT 0,
	`updatedAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_story_push_preferences_user_unique` ON `lamma_story_push_preferences` (`userId`);

CREATE TABLE IF NOT EXISTS `lamma_story_push_deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`storyId` integer NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL DEFAULT 'pending',
	`endpointHint` text,
	`errorMessage` text,
	`createdAt` integer NOT NULL,
	`completedAt` integer
);

CREATE TABLE IF NOT EXISTS `lamma_profile_projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`url` text,
	`imageUrl` text,
	`isArchived` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`text` text,
	`imageUrl` text,
	`likesCount` integer NOT NULL DEFAULT 0,
	`commentsCount` integer NOT NULL DEFAULT 0,
	`savesCount` integer NOT NULL DEFAULT 0,
	`backgroundImage` text,
	`isArchived` integer NOT NULL DEFAULT 0,
	`isPinned` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_post_edits` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`postId` integer NOT NULL,
	`oldText` text,
	`oldImageUrl` text,
	`oldBackgroundImage` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`postId` integer NOT NULL,
	`userId` integer NOT NULL,
	`parentId` integer,
	`text` text,
	`likesCount` integer NOT NULL DEFAULT 0,
	`mediaUrl` text,
	`mediaType` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_likes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`postId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_like_user_post_unique` ON `lamma_likes` (`userId`, `postId`);

CREATE TABLE IF NOT EXISTS `lamma_comment_likes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`commentId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_comment_like_unique` ON `lamma_comment_likes` (`userId`, `commentId`);

CREATE TABLE IF NOT EXISTS `lamma_follows` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`followerId` integer NOT NULL,
	`followingId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_follow_unique` ON `lamma_follows` (`followerId`, `followingId`);

CREATE TABLE IF NOT EXISTS `lamma_saves` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`postId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_save_unique` ON `lamma_saves` (`userId`, `postId`);

CREATE TABLE IF NOT EXISTS `lamma_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`reporterId` integer NOT NULL,
	`reportedUserId` integer,
	`postId` integer,
	`commentId` integer,
	`reason` text NOT NULL,
	`status` text NOT NULL DEFAULT 'open',
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`name` text NOT NULL,
	`imageUrl` text,
	`createdBy` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_group_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`groupId` integer NOT NULL,
	`userId` integer NOT NULL,
	`role` text NOT NULL DEFAULT 'member',
	`joinedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`senderId` integer NOT NULL,
	`receiverId` integer,
	`groupId` integer,
	`text` text,
	`mediaType` text,
	`mediaUrl` text,
	`mediaMeta` text,
	`replyToMessageId` integer,
	`editedAt` integer,
	`hiddenAt` integer,
	`readAt` integer,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_message_edits` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`messageId` integer NOT NULL,
	`editorId` integer NOT NULL,
	`previousText` text,
	`previousMediaUrl` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_group_pins` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`groupId` integer NOT NULL,
	`targetType` text NOT NULL,
	`targetId` integer NOT NULL,
	`pinnedBy` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_group_pin_target_unique` ON `lamma_group_pins` (`groupId`, `targetType`, `targetId`);

CREATE TABLE IF NOT EXISTS `lamma_group_pin_reads` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`pinId` integer NOT NULL,
	`groupId` integer NOT NULL,
	`userId` integer NOT NULL,
	`readAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_group_pin_read_user_pin_unique` ON `lamma_group_pin_reads` (`pinId`, `userId`);

CREATE TABLE IF NOT EXISTS `lamma_message_polls` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`messageId` integer NOT NULL,
	`groupId` integer NOT NULL,
	`createdBy` integer NOT NULL,
	`question` text NOT NULL,
	`optionsJson` text NOT NULL,
	`isClosed` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_message_poll_message_unique` ON `lamma_message_polls` (`messageId`);

CREATE TABLE IF NOT EXISTS `lamma_message_reactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`messageId` integer NOT NULL,
	`userId` integer NOT NULL,
	`emoji` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_message_reaction_user_emoji_unique` ON `lamma_message_reactions` (`messageId`, `userId`, `emoji`);

CREATE TABLE IF NOT EXISTS `lamma_message_poll_votes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`pollId` integer NOT NULL,
	`userId` integer NOT NULL,
	`optionIndex` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_message_poll_vote_poll_user_unique` ON `lamma_message_poll_votes` (`pollId`, `userId`);

CREATE TABLE IF NOT EXISTS `lamma_chat_summaries` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`targetUserId` integer,
	`groupId` integer,
	`summary` text NOT NULL,
	`lastMessageId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_voice_summaries` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`messageId` integer NOT NULL,
	`userId` integer NOT NULL,
	`transcript` text NOT NULL,
	`summary` text NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_voice_summary_message_user_unique` ON `lamma_voice_summaries` (`messageId`, `userId`);

CREATE TABLE IF NOT EXISTS `lamma_notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`actorId` integer NOT NULL,
	`type` text NOT NULL,
	`text` text,
	`postId` integer,
	`commentId` integer,
	`readAt` integer,
	`metadata` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_ad_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`projectName` text NOT NULL,
	`body` text NOT NULL,
	`imageUrl` text,
	`duration` text NOT NULL,
	`status` text NOT NULL DEFAULT 'pending',
	`decidedAt` integer,
	`expiresAt` integer,
	`adId` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_ad_review_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`requestId` integer NOT NULL,
	`actorUserId` integer,
	`fromStatus` text NOT NULL,
	`toStatus` text NOT NULL,
	`note` text,
	`positionKey` text,
	`createdAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_maintenance` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`is_active` integer NOT NULL DEFAULT 0,
	`title` text,
	`image_url` text,
	`updatedAt` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`action` text NOT NULL,
	`actor_user_id` integer,
	`actor_name` text,
	`details` text,
	`created_at` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `lamma_mentions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`postId` integer,
	`commentId` integer,
	`mentionedUserId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_mention_post_unique` ON `lamma_mentions` (`postId`, `mentionedUserId`);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_mention_comment_unique` ON `lamma_mentions` (`commentId`, `mentionedUserId`);

CREATE TABLE IF NOT EXISTS `lamma_presence` (
	`userId` integer PRIMARY KEY,
	`lastSeenAt` integer NOT NULL,
	`typingUntil` integer,
	`typingTo` integer
);

CREATE TABLE IF NOT EXISTS `lamma_reposts` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`userId` integer NOT NULL,
	`postId` integer NOT NULL,
	`quoteText` text,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_repost_user_post_unique` ON `lamma_reposts` (`userId`, `postId`);

CREATE TABLE IF NOT EXISTS `lamma_communities` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text NOT NULL DEFAULT 'other',
	`coverImage` text,
	`ownerId` integer NOT NULL,
	`membersCount` integer NOT NULL DEFAULT 0,
	`postsCount` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_community_slug_unique` ON `lamma_communities` (`slug`);

CREATE TABLE IF NOT EXISTS `lamma_community_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`communityId` integer NOT NULL,
	`userId` integer NOT NULL,
	`role` text NOT NULL DEFAULT 'member',
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_community_member_unique` ON `lamma_community_members` (`communityId`, `userId`);

CREATE TABLE IF NOT EXISTS `lamma_community_posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`communityId` integer NOT NULL,
	`postId` integer NOT NULL,
	`createdAt` integer NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS `lamma_community_post_unique` ON `lamma_community_posts` (`postId`);

CREATE TABLE IF NOT EXISTS `lamma_post_images` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`postId` integer NOT NULL,
	`url` text NOT NULL,
	`position` integer NOT NULL DEFAULT 0,
	`createdAt` integer NOT NULL
);
