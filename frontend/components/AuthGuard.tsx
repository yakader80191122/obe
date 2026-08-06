"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/lib/api";

const PUBLIC_ROUTES = ["/login", "/signup"];

const isRestrictedForFaculty = (path: string) => {
  const restrictedPrefixes = ["/org", "/students", "/users"];
  return restrictedPrefixes.some(
    (prefix) => path === prefix || path.startsWith(prefix + "/")
  );
};

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (PUBLIC_ROUTES.includes(pathname)) return;
    let active = true;
    api.me()
      .then((user) => {
        if (!active) return;
        const roleUpper = user.role?.toUpperCase();
        const isSuperAdmin = roleUpper === "SUPER_ADMIN";

        if (isSuperAdmin) {
          const isCollegesRoute = pathname === "/colleges" || pathname.startsWith("/colleges/");
          if (!isCollegesRoute) {
            router.replace("/colleges");
          }
        } else {
          // Tenant-scoped user (IQAC, HOD, FACULTY)
          const isCollegesRoute = pathname === "/colleges" || pathname.startsWith("/colleges/");
          if (isCollegesRoute || pathname === "/") {
            router.replace("/dashboard");
          } else if (roleUpper === "FACULTY" && isRestrictedForFaculty(pathname)) {
            router.replace("/dashboard");
          }
        }
      })
      .catch((e: unknown) => {
        if (active && e instanceof Error && e.message === "401") {
          router.replace("/login");
        }
      });

    return () => { active = false; };
  }, [pathname, router]);

  return <>{children}</>;
}

