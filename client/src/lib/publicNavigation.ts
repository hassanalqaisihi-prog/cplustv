/**
 * Public paths that use the global return bar. Keeping this policy separate
 * from the React shell makes new pages opt-in by default and testable.
 */
export const PUBLIC_SUBPAGE_PATHS = [
  "/about",
  "/news",
  "/most-read",
  "/gallery",
  "/infographics",
  "/today",
  "/programs",
  "/academy",
  "/privacy",
  "/terms",
  "/profile",
  "/template/a",
  "/template/b",
  "/template/c",
  "/404",
] as const;

export function shouldShowPublicEscape(pathname: string) {
  if (pathname === "/" || pathname === "/live") return false;
  if (pathname.startsWith("/admin")) return false;
  return true;
}
