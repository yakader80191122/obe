export function isPublicAppRoute(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/forgot-password" ||
    pathname === "/terms" ||
    pathname === "/privacy" ||
    pathname === "/security" ||
    pathname === "/guide" ||
    pathname.startsWith("/guide/") ||
    pathname.includes("/fill")
  );
}
