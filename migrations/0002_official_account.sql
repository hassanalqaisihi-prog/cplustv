-- الحساب الرسمي لقناة سي بلس في «لَمّة» (موثّق ذهبي).
-- كلمة المرور معطّلة عمداً (لا تطابق أي صيغة تشفير)، فلا يمكن الدخول به؛ يُدار من لوحة الإدارة فقط.
INSERT INTO `lamma_users` (`username`, `displayName`, `passwordHash`, `verified`, `createdAt`, `updatedAt`)
SELECT 'cplus_tv', 'قناة سي بلس الفضائية', '!disabled', 'gold',
       CAST(strftime('%s','now') AS INTEGER), CAST(strftime('%s','now') AS INTEGER)
WHERE NOT EXISTS (SELECT 1 FROM `lamma_users` WHERE `username` = 'cplus_tv');
