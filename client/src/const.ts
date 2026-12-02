export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/**
 * لا يوجد تسجيل دخول خارجي بعد الاستقلال عن Manus:
 * الإدارة تدخل من /admin، والزوار من حسابات لمّة (/lamma/login).
 */
export const startLogin = () => {
  window.location.href = "/lamma/login";
};
