/**
 * ثوابت جلسة إدارة CPlus TV. الخادم يتحقق من بيانات الدخول ويصدر كوكي HttpOnly موقّعاً.
 */
export const ADMIN_COOKIE_NAME = "cplus_admin_session";

/** سرّ توقيع جلسة الإدارة؛ يُقرأ وقت الطلب لأن أسرار Cloudflare تُضبط مع كل طلب. */
export function adminCookieSecret(): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (env.NODE_ENV === "production") throw new Error("JWT_SECRET غير مضبوط أو أقصر من 32 حرفاً");
    return "cplus-dev-secret-only-for-local-development:admin";
  }
  return `${secret}:admin`;
}
